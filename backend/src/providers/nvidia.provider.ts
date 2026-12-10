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

const CURATED_NVIDIA_MODELS: AIModelInfo[] = [
  {
    id: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    name: 'NVIDIA Nemotron 3.5 Super VL 120B (A12B)',
    provider: 'nvidia',
    family: 'Nemotron 3.5',
    contextWindow: 262144,
    recommended: true,
    available: true
  },
  {
    id: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    name: 'NVIDIA Nemotron 3.5 Lightning 30B (A3B)',
    provider: 'nvidia',
    family: 'Nemotron 3.5',
    contextWindow: 262144,
    recommended: true,
    available: true
  },
  {
    id: 'nvidia/nemotron-3-ultra-550b-a55b',
    name: 'NVIDIA Nemotron 3 Ultra 550B (A55B)',
    provider: 'nvidia',
    family: 'Nemotron 3',
    contextWindow: 1000000,
    recommended: true,
    available: true
  },
  {
    id: 'nvidia/llama-3.3-nemotron-super-49b-v1.5',
    name: 'NVIDIA Llama 3.3 Nemotron Super 49B v1.5',
    provider: 'nvidia',
    family: 'Llama-Nemotron',
    contextWindow: 131072,
    recommended: true,
    available: true
  },
  {
    id: 'nvidia/llama-3.1-nemotron-70b-instruct',
    name: 'NVIDIA Llama 3.1 Nemotron 70B Instruct',
    provider: 'nvidia',
    family: 'Llama-Nemotron',
    contextWindow: 131072,
    available: true
  },
  {
    id: 'nvidia/llama-3.1-nemotron-nano-8b-v1',
    name: 'NVIDIA Llama 3.1 Nemotron Nano 8B v1',
    provider: 'nvidia',
    family: 'Llama-Nemotron',
    contextWindow: 131072,
    available: true
  },
  {
    id: 'meta/llama-3.3-70b-instruct',
    name: 'Meta Llama 3.3 70B Instruct (NVIDIA NIM)',
    provider: 'nvidia',
    family: 'Llama',
    contextWindow: 131072,
    available: true
  }
];

interface OpenAIChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
      reasoning_content?: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  error?: {
    message?: string;
  };
  detail?: string;
}

interface OpenAIModelsResponse {
  data?: Array<{ id: string }>;
}

export class NvidiaProvider implements AIProvider {
  public readonly id = 'nvidia' as const;
  public readonly displayName = 'NVIDIA API Catalog / NIM';

  private getApiKey(): string {
    return process.env.NVIDIA_API_KEY ?? config.nvidia.apiKey;
  }

  public getBaseUrl(): string {
    return (process.env.NVIDIA_BASE_URL ?? config.nvidia.baseUrl).replace(/\/+$/, '');
  }

  public isConfigured(): boolean {
    return Boolean(this.getApiKey().trim());
  }

  public async listModels(): Promise<AIModelInfo[]> {
    const configured = this.isConfigured();
    const configuredDefaultId = (process.env.NVIDIA_MODEL_ID ?? config.nvidia.defaultModelId).trim();

    const ensureConfiguredModel = (list: AIModelInfo[]): AIModelInfo[] => {
      if (configuredDefaultId && !list.some((m) => m.id === configuredDefaultId)) {
        return [
          {
            id: configuredDefaultId,
            name: `${configuredDefaultId} (Configured)`,
            provider: 'nvidia',
            family: 'NVIDIA Gateway / NIM',
            recommended: true,
            available: configured
          },
          ...list
        ];
      }
      return list;
    };

    try {
      const headers: Record<string, string> = {};
      if (configured) {
        headers.Authorization = `Bearer ${this.getApiKey()}`;
      }
      const res = await fetchWithTimeout(`${this.getBaseUrl()}/models`, { method: 'GET', headers }, 8000);
      if (!res.ok) {
        return ensureConfiguredModel(CURATED_NVIDIA_MODELS.map((m) => ({ ...m, available: configured })));
      }
      const body = (await res.json()) as OpenAIModelsResponse;
      const liveIds = new Set((body.data ?? []).map((item) => item.id));
      const merged = CURATED_NVIDIA_MODELS.map((m) => ({
        ...m,
        available: configured && (liveIds.size === 0 || liveIds.has(m.id))
      }));
      for (const id of liveIds) {
        if (
          !merged.some((m) => m.id === id) &&
          (id.startsWith('nvidia/') || id.startsWith('meta/llama'))
        ) {
          merged.push({
            id,
            name: id,
            provider: 'nvidia',
            family: id.includes('nemotron') ? 'Nemotron' : 'NVIDIA NIM',
            available: configured
          });
        }
      }
      return ensureConfiguredModel(merged);
    } catch {
      return ensureConfiguredModel(CURATED_NVIDIA_MODELS.map((m) => ({ ...m, available: configured })));
    }
  }

  public async generate(request: AIGenerateRequest): Promise<AIGenerateResponse> {
    const apiKey = this.getApiKey().trim();
    if (!apiKey) {
      throw new AIProviderError(
        this.id,
        request.modelId,
        'NVIDIA_API_KEY is not configured',
        401,
        false,
        true
      );
    }

    const started = Date.now();
    const timeoutMs = request.timeoutMs ?? 25000;

    const isNemotronReasoning = /nemotron-3/i.test(request.modelId);
    const requestBody: Record<string, unknown> = {
      model: request.modelId,
      messages: request.messages,
      temperature: request.temperature ?? 0.6,
      max_tokens: request.maxTokens ?? 512,
      stream: false
    };
    if (isNemotronReasoning) {
      requestBody.chat_template_kwargs = { enable_thinking: false };
    }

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
          body: JSON.stringify(requestBody)
        },
        timeoutMs
      );
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      throw new AIProviderError(
        this.id,
        request.modelId,
        isAbort
          ? `NVIDIA inference timed out after ${timeoutMs}ms`
          : `NVIDIA network error: ${err instanceof Error ? err.message : 'unknown'}`,
        isAbort ? 504 : 502,
        true,
        false
      );
    }

    const latencyMs = Date.now() - started;

    if (res.status === 401 || res.status === 403) {
      throw new AIProviderError(
        this.id,
        request.modelId,
        `NVIDIA API authentication failed (${res.status}). Check NVIDIA_API_KEY.`,
        res.status,
        false,
        true
      );
    }

    if (!res.ok) {
      let detail = `NVIDIA API returned HTTP ${res.status}`;
      try {
        const errJson = (await res.json()) as OpenAIChatCompletionResponse;
        const msg = errJson.error?.message || errJson.detail;
        if (msg) {
          detail = `NVIDIA API error (${res.status}): ${msg}`;
        }
      } catch {
        detail = `NVIDIA API returned HTTP ${res.status}`;
      }
      const retryable = res.status === 429 || res.status >= 500;
      throw new AIProviderError(this.id, request.modelId, detail, res.status, retryable, false);
    }

    const payload = (await res.json()) as OpenAIChatCompletionResponse;
    const content = (payload.choices?.[0]?.message?.content ?? '').trim();
    if (!content) {
      throw new AIProviderError(
        this.id,
        request.modelId,
        'NVIDIA API returned an empty completion',
        502,
        true,
        false
      );
    }

    return {
      content,
      provider: this.id,
      modelId: request.modelId,
      latencyMs,
      usage: payload.usage
        ? {
            promptTokens: payload.usage.prompt_tokens,
            completionTokens: payload.usage.completion_tokens,
            totalTokens: payload.usage.total_tokens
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
        lastError: 'NVIDIA_API_KEY is not configured',
        checkedAt
      };
    }
    try {
      const res = await fetchWithTimeout(
        `${this.getBaseUrl()}/models`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${this.getApiKey()}` }
        },
        8000
      );
      if (res.status === 401 || res.status === 403) {
        return {
          provider: this.id,
          configured: true,
          healthy: false,
          baseUrl: this.getBaseUrl(),
          lastError: `Invalid NVIDIA API credentials (${res.status})`,
          checkedAt
        };
      }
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
