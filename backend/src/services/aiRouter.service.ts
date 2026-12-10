import { SettingsModel } from '../models/repositories.js';
import type { AIProviderId } from '../models/types.js';
import {
  AIProviderError,
  type AIGenerateResponse,
  type AIModelInfo,
  type AIProvider,
  type ChatMessage,
  type ProviderHealth
} from '../providers/ai.provider.js';
import { DeepSeekProvider } from '../providers/deepseek.provider.js';
import { GeminiProvider } from '../providers/gemini.provider.js';
import { NvidiaProvider } from '../providers/nvidia.provider.js';
import { OpenAIProvider } from '../providers/openai.provider.js';
import { PythonProvider } from '../providers/python.provider.js';
import { sleep } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export interface RoutedGenerateOptions {
  messages: ChatMessage[];
  preferredProvider?: AIProviderId;
  preferredModelId?: string;
  temperature?: number;
  maxTokens?: number;
  allowFallback?: boolean;
}

export interface RoutedGenerateResult extends AIGenerateResponse {
  fallbackUsed: boolean;
  attempts: Array<{
    provider: AIProviderId;
    modelId: string;
    success: boolean;
    error?: string;
  }>;
}

export class AIRouterService {
  private providers: Map<AIProviderId, AIProvider>;
  private statusListeners: Array<(status: ProviderHealth) => void> = [];

  constructor(customProviders?: Partial<Record<AIProviderId, AIProvider>>) {
    this.providers = new Map<AIProviderId, AIProvider>([
      ['nvidia', customProviders?.nvidia ?? new NvidiaProvider()],
      ['openai', customProviders?.openai ?? new OpenAIProvider()],
      ['gemini', customProviders?.gemini ?? new GeminiProvider()],
      ['deepseek', customProviders?.deepseek ?? new DeepSeekProvider()],
      ['python', customProviders?.python ?? new PythonProvider()]
    ]);
  }

  public setProvider(provider: AIProvider): void {
    this.providers.set(provider.id, provider);
  }

  public getProvider(id: AIProviderId): AIProvider {
    const provider = this.providers.get(id);
    if (!provider) {
      throw new AppError(`Unknown AI provider: ${id}`, 400, 'INVALID_PROVIDER');
    }
    return provider;
  }

  public onProviderStatus(listener: (status: ProviderHealth) => void): void {
    this.statusListeners.push(listener);
  }

  private emitStatus(status: ProviderHealth): void {
    for (const listener of this.statusListeners) {
      listener(status);
    }
  }

  public isNvidiaOnly(): boolean {
    return process.env.NVIDIA_ONLY !== 'false';
  }

  public async listAllModels(): Promise<{
    primaryProvider: AIProviderId;
    primaryModelId: string;
    nvidiaOnly: boolean;
    models: AIModelInfo[];
    providers: ProviderHealth[];
  }> {
    const settings = await SettingsModel.getAISettings();
    const nvidiaOnly = this.isNvidiaOnly();
    const providerList = nvidiaOnly
      ? [this.getProvider('nvidia')]
      : Array.from(this.providers.values());

    const [modelsByProvider, healthByProvider] = await Promise.all([
      Promise.all(providerList.map((p) => p.listModels())),
      Promise.all(providerList.map((p) => p.checkHealth()))
    ]);

    healthByProvider.forEach((h) => this.emitStatus(h));

    return {
      primaryProvider: nvidiaOnly ? 'nvidia' : settings.primaryProvider,
      primaryModelId: settings.primaryModelId,
      nvidiaOnly,
      models: modelsByProvider.flat(),
      providers: healthByProvider
    };
  }

  public async generateWithFallback(options: RoutedGenerateOptions): Promise<RoutedGenerateResult> {
    const settings = await SettingsModel.getAISettings();
    const nvidiaOnly = this.isNvidiaOnly();
    const primaryTarget = {
      provider: nvidiaOnly ? ('nvidia' as const) : (options.preferredProvider ?? settings.primaryProvider),
      modelId: options.preferredModelId ?? settings.primaryModelId
    };

    const targets: Array<{ provider: AIProviderId; modelId: string }> = [primaryTarget];

    if (options.allowFallback !== false) {
      for (const fallback of settings.fallbackChain) {
        if (nvidiaOnly && fallback.provider !== 'nvidia') {
          continue;
        }
        const duplicate = targets.some(
          (t) => t.provider === fallback.provider && t.modelId === fallback.modelId
        );
        if (!duplicate) {
          targets.push(fallback);
        }
      }
    }

    const attempts: RoutedGenerateResult['attempts'] = [];
    const maxRetries = Math.min(Math.max(settings.maxRetries, 0), 3);
    const timeoutMs = settings.timeoutMs;

    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index];
      if (!target) continue;
      const provider = this.getProvider(target.provider);

      if (index > 0 && !provider.isConfigured()) {
        attempts.push({
          provider: target.provider,
          modelId: target.modelId,
          success: false,
          error: 'Provider not configured; skipped in fallback chain'
        });
        continue;
      }

      let lastErr: unknown;
      for (let retry = 0; retry <= maxRetries; retry += 1) {
        try {
          const response = await provider.generate({
            modelId: target.modelId,
            messages: options.messages,
            temperature: options.temperature ?? settings.temperature,
            maxTokens: options.maxTokens ?? settings.maxTokens,
            timeoutMs
          });

          attempts.push({
            provider: target.provider,
            modelId: target.modelId,
            success: true
          });

          this.emitStatus({
            provider: target.provider,
            configured: true,
            healthy: true,
            baseUrl: provider.getBaseUrl(),
            checkedAt: new Date().toISOString()
          });

          if (index > 0) {
            await logger.warn('ai-router', 'Primary AI model failed; fallback model succeeded', {
              primary: primaryTarget,
              fallback: target,
              attempts
            });
          }

          return {
            ...response,
            fallbackUsed: index > 0,
            attempts
          };
        } catch (err) {
          lastErr = err;
          const isProviderErr = err instanceof AIProviderError;
          if (isProviderErr && (!err.retryable || err.isAuthError)) {
            break;
          }
          if (retry < maxRetries) {
            const backoffMs = Math.min(150 * Math.pow(2, retry), 1500);
            await sleep(backoffMs);
          }
        }
      }

      const errorMessage = lastErr instanceof Error ? lastErr.message : 'Unknown AI provider error';
      attempts.push({
        provider: target.provider,
        modelId: target.modelId,
        success: false,
        error: errorMessage
      });

      this.emitStatus({
        provider: target.provider,
        configured: provider.isConfigured(),
        healthy: false,
        baseUrl: provider.getBaseUrl(),
        lastError: errorMessage,
        checkedAt: new Date().toISOString()
      });

      await logger.warn('ai-router', `AI generation attempt failed for ${target.provider}/${target.modelId}`, {
        error: errorMessage
      });

      if (
        options.allowFallback === false &&
        lastErr instanceof AIProviderError &&
        lastErr.isAuthError
      ) {
        throw new AppError(lastErr.message, 401, 'AI_INVALID_CREDENTIALS', { attempts });
      }
    }

    const firstAuthError = attempts.find((a) => /authentication|invalid|api_key|not configured/i.test(a.error ?? ''));
    const statusCode = firstAuthError && attempts.length === 1 ? 401 : 503;
    const code = statusCode === 401 ? 'AI_INVALID_CREDENTIALS' : 'AI_ALL_PROVIDERS_FAILED';
    const summary = attempts
      .map((a) => `${a.modelId}: ${a.error ?? 'failed'}`)
      .join(' | ');

    throw new AppError(
      summary
        ? `AI generation failed — ${summary}`
        : 'All configured AI models failed to generate a response',
      statusCode,
      code,
      { attempts }
    );
  }
}

export const aiRouterService = new AIRouterService();
