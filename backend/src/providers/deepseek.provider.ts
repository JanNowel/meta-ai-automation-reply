import { config } from '../config/env.js';
import {
  AIProviderError,
  fetchWithTimeout,
  type AIGenerateRequest,
  type AIGenerateResponse,
  type AIModelInfo,
  type AIProvider,
  type ProviderHealth
} from './ai.provider.js';

interface DeepSeekResponse {
  choices?: Array<{ message?: { content?: string | null } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
}

export class DeepSeekProvider implements AIProvider {
  public readonly id = 'deepseek' as const;
  public readonly displayName = 'DeepSeek';

  private getApiKey(): string {
    return process.env.DEEPSEEK_API_KEY ?? config.deepseek.apiKey;
  }

  public getBaseUrl(): string {
    return (process.env.DEEPSEEK_BASE_URL ?? config.deepseek.baseUrl).replace(/\/+$/, '');
  }

  public isConfigured(): boolean {
    return Boolean(this.getApiKey().trim());
  }

  public async listModels(): Promise<AIModelInfo[]> {
    const available = this.isConfigured();
    return [
      {
        id: 'deepseek-chat',
        name: 'DeepSeek Chat',
        provider: 'deepseek',
        family: 'DeepSeek',
        contextWindow: 65536,
        available
      },
      {
        id: 'deepseek-reasoner',
        name: 'DeepSeek Reasoner',
        provider: 'deepseek',
        family: 'DeepSeek',
        contextWindow: 65536,
        available
      }
    ];
  }

  public async generate(request: AIGenerateRequest): Promise<AIGenerateResponse> {
    const apiKey = this.getApiKey().trim();
    if (!apiKey) {
      throw new AIProviderError(
        this.id,
        request.modelId,
        'DEEPSEEK_API_KEY is not configured',
        401,
        false,
        true
      );
    }

    const started = Date.now();
    const timeoutMs = request.timeoutMs ?? 25000;

    let res: Response;
    try {
      res = await fetchWithTimeout(
        `${this.getBaseUrl()}/chat/completions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            model: request.modelId,
            messages: request.messages,
            temperature: request.temperature ?? 0.6,
            max_tokens: request.maxTokens ?? 512
          })
        },
        timeoutMs
      );
    } catch (err) {
      throw new AIProviderError(
        this.id,
        request.modelId,
        `DeepSeek request failed: ${err instanceof Error ? err.message : 'unknown'}`,
        502,
        true,
        false
      );
    }

    if (res.status === 401 || res.status === 403) {
      throw new AIProviderError(this.id, request.modelId, 'Invalid DeepSeek API key', res.status, false, true);
    }

    if (!res.ok) {
      throw new AIProviderError(
        this.id,
        request.modelId,
        `DeepSeek returned HTTP ${res.status}`,
        res.status,
        res.status === 429 || res.status >= 500,
        false
      );
    }

    const data = (await res.json()) as DeepSeekResponse;
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new AIProviderError(this.id, request.modelId, 'DeepSeek returned empty content', 502, true, false);
    }

    return {
      content,
      provider: this.id,
      modelId: request.modelId,
      latencyMs: Date.now() - started,
      usage: data.usage
        ? {
            promptTokens: data.usage.prompt_tokens,
            completionTokens: data.usage.completion_tokens,
            totalTokens: data.usage.total_tokens
          }
        : undefined
    };
  }

  public async checkHealth(): Promise<ProviderHealth> {
    const checkedAt = new Date().toISOString();
    if (!this.isConfigured()) {
      return {
        provider: this.id,
        configured: false,
        healthy: false,
        baseUrl: this.getBaseUrl(),
        lastError: 'DEEPSEEK_API_KEY is not configured',
        checkedAt
      };
    }
    try {
      const res = await fetchWithTimeout(
        `${this.getBaseUrl()}/models`,
        { method: 'GET', headers: { Authorization: `Bearer ${this.getApiKey()}` } },
        8000
      );
      return {
        provider: this.id,
        configured: true,
        healthy: res.ok,
        baseUrl: this.getBaseUrl(),
        lastError: res.ok ? undefined : `HTTP ${res.status}`,
        checkedAt
      };
    } catch (err) {
      return {
        provider: this.id,
        configured: true,
        healthy: false,
        baseUrl: this.getBaseUrl(),
        lastError: err instanceof Error ? err.message : 'Connection failed',
        checkedAt
      };
    }
  }
}
