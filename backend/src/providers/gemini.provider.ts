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

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
}

export class GeminiProvider implements AIProvider {
  public readonly id = 'gemini' as const;
  public readonly displayName = 'Google Gemini';

  private getApiKey(): string {
    return process.env.GEMINI_API_KEY ?? config.gemini.apiKey;
  }

  public getBaseUrl(): string {
    return 'https://generativelanguage.googleapis.com/v1beta';
  }

  public isConfigured(): boolean {
    return Boolean(this.getApiKey().trim());
  }

  public async listModels(): Promise<AIModelInfo[]> {
    const available = this.isConfigured();
    return [
      {
        id: 'gemini-2.0-flash',
        name: 'Gemini 2.0 Flash',
        provider: 'gemini',
        family: 'Gemini',
        contextWindow: 1048576,
        available
      },
      {
        id: 'gemini-2.5-flash',
        name: 'Gemini 2.5 Flash',
        provider: 'gemini',
        family: 'Gemini',
        contextWindow: 1048576,
        available
      }
    ];
  }

  public async generate(request: AIGenerateRequest): Promise<AIGenerateResponse> {
    const apiKey = this.getApiKey().trim();
    if (!apiKey) {
      throw new AIProviderError(this.id, request.modelId, 'GEMINI_API_KEY is not configured', 401, false, true);
    }

    const started = Date.now();
    const timeoutMs = request.timeoutMs ?? 25000;
    const systemMsg = request.messages.find((m) => m.role === 'system')?.content;
    const contents = request.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));

    let res: Response;
    try {
      res = await fetchWithTimeout(
        `${this.getBaseUrl()}/models/${encodeURIComponent(request.modelId)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify({
            systemInstruction: systemMsg ? { parts: [{ text: systemMsg }] } : undefined,
            contents,
            generationConfig: {
              temperature: request.temperature ?? 0.6,
              maxOutputTokens: request.maxTokens ?? 512
            }
          })
        },
        timeoutMs
      );
    } catch (err) {
      throw new AIProviderError(
        this.id,
        request.modelId,
        `Gemini request failed: ${err instanceof Error ? err.message : 'unknown'}`,
        502,
        true,
        false
      );
    }

    if (res.status === 401 || res.status === 403) {
      throw new AIProviderError(this.id, request.modelId, 'Invalid Gemini API key', res.status, false, true);
    }

    if (!res.ok) {
      throw new AIProviderError(
        this.id,
        request.modelId,
        `Gemini returned HTTP ${res.status}`,
        res.status,
        res.status === 429 || res.status >= 500,
        false
      );
    }

    const data = (await res.json()) as GeminiResponse;
    const content = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim();

    if (!content) {
      throw new AIProviderError(this.id, request.modelId, 'Gemini returned empty content', 502, true, false);
    }

    return {
      content,
      provider: this.id,
      modelId: request.modelId,
      latencyMs: Date.now() - started,
      usage: data.usageMetadata
        ? {
            promptTokens: data.usageMetadata.promptTokenCount,
            completionTokens: data.usageMetadata.candidatesTokenCount,
            totalTokens: data.usageMetadata.totalTokenCount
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
        lastError: 'GEMINI_API_KEY is not configured',
        checkedAt
      };
    }
    try {
      const res = await fetchWithTimeout(
        `${this.getBaseUrl()}/models`,
        { method: 'GET', headers: { 'x-goog-api-key': this.getApiKey() } },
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
