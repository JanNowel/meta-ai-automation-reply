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

interface OpenAIResponse {
  choices?: Array<{ message?: { content?: string | null } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  error?: { message?: string };
}

export class OpenAIProvider implements AIProvider {
  public readonly id = 'openai' as const;
  public readonly displayName = 'OpenAI Compatible';

  private getApiKey(): string {
    return process.env.OPENAI_API_KEY ?? config.openai.apiKey;
  }

  public getBaseUrl(): string {
    return (process.env.OPENAI_BASE_URL ?? config.openai.baseUrl).replace(/\/+$/, '');
  }

  public isConfigured(): boolean {
    return Boolean(this.getApiKey().trim());
  }

  public async listModels(): Promise<AIModelInfo[]> {
    const available = this.isConfigured();
    return [
      {
        id: 'gpt-4o-mini',
        name: 'GPT-4o Mini',
        provider: 'openai',
        family: 'OpenAI',
        contextWindow: 128000,
        available
      },
      {
        id: 'gpt-4o',
        name: 'GPT-4o',
        provider: 'openai',
        family: 'OpenAI',
        contextWindow: 128000,
        available
      }
    ];
  }

  public async generate(request: AIGenerateRequest): Promise<AIGenerateResponse> {
    const apiKey = this.getApiKey().trim();
    if (!apiKey) {
      throw new AIProviderError(this.id, request.modelId, 'OPENAI_API_KEY is not configured', 401, false, true);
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
        `OpenAI request failed: ${err instanceof Error ? err.message : 'unknown'}`,
        502,
        true,
        false
      );
    }

    if (res.status === 401 || res.status === 403) {
      throw new AIProviderError(this.id, request.modelId, 'Invalid OpenAI API key', res.status, false, true);
    }

    if (!res.ok) {
      throw new AIProviderError(
        this.id,
        request.modelId,
        `OpenAI returned HTTP ${res.status}`,
        res.status,
        res.status === 429 || res.status >= 500,
        false
      );
    }

    const data = (await res.json()) as OpenAIResponse;
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new AIProviderError(this.id, request.modelId, 'OpenAI returned empty response', 502, true, false);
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
        lastError: 'OPENAI_API_KEY is not configured',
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
