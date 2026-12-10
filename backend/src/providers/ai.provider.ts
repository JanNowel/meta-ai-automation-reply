import type { AIProviderId } from '../models/types.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AIModelInfo {
  id: string;
  name: string;
  provider: AIProviderId;
  family: string;
  contextWindow?: number;
  recommended?: boolean;
  available: boolean;
}

export interface AIGenerateRequest {
  modelId: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

export interface AIGenerateResponse {
  content: string;
  provider: AIProviderId;
  modelId: string;
  latencyMs: number;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

export interface ProviderHealth {
  provider: AIProviderId;
  configured: boolean;
  healthy: boolean;
  baseUrl: string;
  lastError?: string;
  checkedAt: string;
}

export class AIProviderError extends Error {
  public readonly provider: AIProviderId;
  public readonly modelId: string;
  public readonly statusCode: number;
  public readonly retryable: boolean;
  public readonly isAuthError: boolean;

  constructor(
    provider: AIProviderId,
    modelId: string,
    message: string,
    statusCode = 502,
    retryable = true,
    isAuthError = false
  ) {
    super(message);
    this.name = 'AIProviderError';
    this.provider = provider;
    this.modelId = modelId;
    this.statusCode = statusCode;
    this.retryable = retryable;
    this.isAuthError = isAuthError;
  }
}

export interface AIProvider {
  readonly id: AIProviderId;
  readonly displayName: string;
  isConfigured(): boolean;
  getBaseUrl(): string;
  listModels(): Promise<AIModelInfo[]>;
  generate(request: AIGenerateRequest): Promise<AIGenerateResponse>;
  checkHealth(): Promise<ProviderHealth>;
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
