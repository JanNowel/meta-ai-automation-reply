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

interface PythonGenerateResponse {
  content?: string;
  model_id?: string;
  latency_ms?: number;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

interface PythonModelsResponse {
  models?: Array<{
    id: string;
    name: string;
    family?: string;
    available?: boolean;
  }>;
}

export class PythonProvider implements AIProvider {
  public readonly id = 'python' as const;
  public readonly displayName = 'Python FastAPI Custom AI Service';

  private getApiKey(): string {
    return process.env.PYTHON_AI_API_KEY ?? config.pythonAi.apiKey;
  }

  public getBaseUrl(): string {
    return (process.env.PYTHON_AI_URL ?? config.pythonAi.url).replace(/\/+$/, '');
  }

  public isConfigured(): boolean {
    return Boolean(this.getBaseUrl().trim());
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const apiKey = this.getApiKey().trim();
    if (apiKey) {
      headers['X-API-Key'] = apiKey;
    }
    return headers;
  }

  public async listModels(): Promise<AIModelInfo[]> {
    try {
      const res = await fetchWithTimeout(
        `${this.getBaseUrl()}/api/models`,
        { method: 'GET', headers: this.buildHeaders() },
        5000
      );
      if (!res.ok) {
        return [
          {
            id: 'custom-fast-responder',
            name: 'Python Custom Fast Responder',
            provider: 'python',
            family: 'Custom Python',
            available: false
          }
        ];
      }
      const data = (await res.json()) as PythonModelsResponse;
      return (data.models ?? []).map((m) => ({
        id: m.id,
        name: m.name,
        provider: 'python',
        family: m.family ?? 'Custom Python',
        available: m.available ?? true
      }));
    } catch {
      return [
        {
          id: 'custom-fast-responder',
          name: 'Python Custom Fast Responder',
          provider: 'python',
          family: 'Custom Python',
          available: false
        }
      ];
    }
  }

  public async generate(request: AIGenerateRequest): Promise<AIGenerateResponse> {
    const started = Date.now();
    const timeoutMs = request.timeoutMs ?? 25000;

    let res: Response;
    try {
      res = await fetchWithTimeout(
        `${this.getBaseUrl()}/api/generate`,
        {
          method: 'POST',
          headers: this.buildHeaders(),
          body: JSON.stringify({
            model_id: request.modelId,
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
        `Python AI service unreachable: ${err instanceof Error ? err.message : 'unknown'}`,
        503,
        true,
        false
      );
    }

    if (res.status === 401 || res.status === 403) {
      throw new AIProviderError(
        this.id,
        request.modelId,
        'Python AI service rejected API key',
        res.status,
        false,
        true
      );
    }

    if (!res.ok) {
      throw new AIProviderError(
        this.id,
        request.modelId,
        `Python AI service returned HTTP ${res.status}`,
        res.status,
        res.status >= 500,
        false
      );
    }

    const data = (await res.json()) as PythonGenerateResponse;
    const content = data.content?.trim();
    if (!content) {
      throw new AIProviderError(this.id, request.modelId, 'Python AI service returned empty text', 502, true, false);
    }

    return {
      content,
      provider: this.id,
      modelId: data.model_id ?? request.modelId,
      latencyMs: data.latency_ms ?? Date.now() - started,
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
    try {
      const res = await fetchWithTimeout(
        `${this.getBaseUrl()}/health`,
        { method: 'GET', headers: this.buildHeaders() },
        5000
      );
      return {
        provider: this.id,
        configured: this.isConfigured(),
        healthy: res.ok,
        baseUrl: this.getBaseUrl(),
        lastError: res.ok ? undefined : `HTTP ${res.status}`,
        checkedAt
      };
    } catch (err) {
      return {
        provider: this.id,
        configured: this.isConfigured(),
        healthy: false,
        baseUrl: this.getBaseUrl(),
        lastError: err instanceof Error ? err.message : 'Service offline',
        checkedAt
      };
    }
  }
}
