export type SupportedLanguage = 'en' | 'tl' | 'ceb' | 'mixed';
export type AIProviderId = 'nvidia' | 'openai' | 'gemini' | 'deepseek' | 'python';
export type MessagingProviderId =
  | 'personal-messenger'
  | 'facebook-page'
  | 'mock-dev'
  | 'authorized-webhook';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'operator';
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

export interface ProviderHealth {
  provider: AIProviderId;
  configured: boolean;
  healthy: boolean;
  baseUrl: string;
  lastError?: string;
  checkedAt: string;
}

export interface AISettings {
  id: string;
  primaryProvider: AIProviderId;
  primaryModelId: string;
  fallbackChain: Array<{ provider: AIProviderId; modelId: string }>;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  maxRetries: number;
  contextWindowMessages: number;
  personality: {
    assistantName: string;
    tone: 'friendly' | 'professional' | 'casual' | 'concise';
    customInstructions: string;
    maxReplyCharacters: number;
    replyInSameLanguage: boolean;
  };
  updatedAt: string;
}

export interface MessagingStatus {
  provider: MessagingProviderId;
  displayName: string;
  connected: boolean;
  authorized: boolean;
  isOfficialPersonalMessenger: boolean;
  isMock: boolean;
  canAutoSend: boolean;
  complianceNotice: string;
  lastError?: string;
  updatedAt: string;
}

export interface MessagingDiagnostics {
  provider: MessagingProviderId;
  status: MessagingStatus;
  officialPersonalMessengerApiAvailable: false;
  metaPolicySummary: string;
  prohibitedMethodsAvoided: string[];
  capabilities: {
    receiveMessages: boolean;
    autoSendMessages: boolean;
    deliveryVerification: boolean;
    webhookSignatureVerification: boolean;
  };
  recentErrors: string[];
  checkedAt: string;
}

export interface Conversation {
  id: string;
  contactId: string;
  contactName: string;
  channel: MessagingProviderId;
  isSimulated: boolean;
  detectedLanguage: SupportedLanguage;
  lastMessagePreview: string;
  lastMessageAt: string;
  messageCount: number;
  blocked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MessageItem {
  id: string;
  conversationId: string;
  externalEventId?: string;
  direction: 'inbound' | 'outbound';
  senderId: string;
  senderName: string;
  content: string;
  detectedLanguage: SupportedLanguage;
  provider?: AIProviderId;
  modelId?: string;
  fallbackUsed?: boolean;
  latencyMs?: number;
  status: string;
  isSimulated: boolean;
  errorMessage?: string;
  deliveryReceiptId?: string;
  createdAt: string;
}

export interface AutomationSettings {
  id: string;
  enabled: boolean;
  emergencyStopped: boolean;
  emergencyStoppedAt?: string;
  emergencyStopReason?: string;
  autoReplyDelayMs: number;
  maxRepliesPerContactPerHour: number;
  duplicateWindowSeconds: number;
  blockedContactIds: string[];
  allowedLanguages: SupportedLanguage[];
  allowMockAutoSend: boolean;
  requireAuthorizedConnector: boolean;
  updatedAt: string;
}

export interface LogEntry {
  id: string;
  level: 'info' | 'warn' | 'error' | 'security';
  category: string;
  message: string;
  correlationId?: string;
  context?: Record<string, unknown>;
  createdAt: string;
}

export interface RealtimeEventItem {
  id: string;
  event: string;
  timestamp: string;
  payload: unknown;
}
