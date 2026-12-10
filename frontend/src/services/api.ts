import type {
  AIModelInfo,
  AIProviderId,
  AISettings,
  AuthUser,
  AutomationSettings,
  Conversation,
  LogEntry,
  MessageItem,
  MessagingDiagnostics,
  MessagingProviderId,
  MessagingStatus,
  ProviderHealth
} from '@/types';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || '/api';
const TOKEN_KEY = 'messenger_ai_jwt_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined)
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string; code?: string };
  };

  if (!res.ok) {
    throw new ApiError(
      data.error?.message || `Request failed with status ${res.status}`,
      res.status,
      data.error?.code || 'API_ERROR'
    );
  }

  return data as T;
}

export const api = {
  health: () =>
    request<{
      ok: boolean;
      database: { engine: string; connected: boolean; mode: string; projectId: string; error?: string };
      messaging: { provider: string; connected: boolean; isMock: boolean; canAutoSend: boolean };
    }>('/health'),

  auth: {
    register: (payload: { email: string; name: string; password: string }) =>
      request<{ token: string; user: AuthUser }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    login: (payload: { email: string; password: string }) =>
      request<{ token: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    me: () => request<{ user: AuthUser }>('/auth/me')
  },

  ai: {
    getModels: () =>
      request<{
        primaryProvider: AIProviderId;
        primaryModelId: string;
        models: AIModelInfo[];
        providers: ProviderHealth[];
      }>('/ai/models'),
    getSettings: () => request<{ settings: AISettings }>('/ai/settings'),
    updateSettings: (patch: Partial<AISettings>) =>
      request<{ settings: AISettings }>('/ai/settings', {
        method: 'PUT',
        body: JSON.stringify(patch)
      }),
    generate: (payload: {
      message: string;
      conversationId?: string;
      provider?: AIProviderId;
      modelId?: string;
    }) =>
      request<{
        content: string;
        provider: AIProviderId;
        modelId: string;
        fallbackUsed: boolean;
        latencyMs: number;
        detectedLanguage: { language: string; label: string; confidence: number };
      }>('/ai/generate', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    test: (payload: { provider?: AIProviderId; modelId?: string; prompt?: string }) =>
      request<{
        ok: boolean;
        provider: AIProviderId;
        modelId: string;
        latencyMs: number;
        sampleResponse: string;
      }>('/ai/test', {
        method: 'POST',
        body: JSON.stringify(payload)
      })
  },

  messaging: {
    getStatus: () =>
      request<{ status: MessagingStatus; availableProviders: MessagingStatus[] }>('/messaging/status'),
    connect: (payload: { provider: MessagingProviderId; webhookUrl?: string }) =>
      request<{ status: MessagingStatus }>('/messaging/connect', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    disconnect: () =>
      request<{ status: MessagingStatus }>('/messaging/disconnect', {
        method: 'POST'
      }),
    test: () =>
      request<{ ok: boolean; isSimulated: boolean; message: string; diagnostics: MessagingDiagnostics }>(
        '/messaging/test',
        { method: 'POST', body: JSON.stringify({}) }
      ),
    diagnostics: () => request<{ diagnostics: MessagingDiagnostics }>('/messaging/diagnostics'),
    injectMockIncoming: (payload: {
      eventId?: string;
      senderId: string;
      senderName: string;
      content: string;
      simulateDeliveryFailure?: boolean;
    }) =>
      request<{
        isSimulated: boolean;
        simulationNotice: string;
        result: { status: string; reason?: string; outboundMessage?: MessageItem };
      }>('/messaging/mock/incoming', {
        method: 'POST',
        body: JSON.stringify(payload)
      })
  },

  conversations: {
    list: () => request<{ conversations: Conversation[] }>('/conversations'),
    get: (id: string) => request<{ conversation: Conversation }>(`/conversations/${id}`),
    getMessages: (id: string) =>
      request<{ conversation: Conversation; messages: MessageItem[] }>(`/conversations/${id}/messages`),
    remove: (id: string) =>
      request<{ deleted: boolean; id: string }>(`/conversations/${id}`, {
        method: 'DELETE'
      })
  },

  automation: {
    getSettings: () => request<{ settings: AutomationSettings }>('/automation/settings'),
    updateSettings: (patch: Partial<AutomationSettings>) =>
      request<{ settings: AutomationSettings }>('/automation/settings', {
        method: 'PUT',
        body: JSON.stringify(patch)
      }),
    enable: () => request<{ settings: AutomationSettings }>('/automation/enable', { method: 'POST' }),
    disable: () => request<{ settings: AutomationSettings }>('/automation/disable', { method: 'POST' }),
    emergencyStop: (reason?: string) =>
      request<{ settings: AutomationSettings }>('/automation/emergency-stop', {
        method: 'POST',
        body: JSON.stringify({ reason })
      })
  },

  logs: {
    list: (level?: string) =>
      request<{ logs: LogEntry[] }>(level ? `/logs?level=${encodeURIComponent(level)}` : '/logs'),
    get: (id: string) => request<{ log: LogEntry }>(`/logs/${id}`)
  }
};
