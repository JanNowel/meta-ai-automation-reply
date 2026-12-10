export type SupportedLanguage = 'en' | 'tl' | 'ceb' | 'mixed';

export type AIProviderId = 'nvidia' | 'openai' | 'gemini' | 'deepseek' | 'python';

export type MessagingProviderId =
  | 'personal-messenger'
  | 'facebook-page'
  | 'mock-dev'
  | 'authorized-webhook';

export interface UserDocument extends Record<string, unknown> {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'operator';
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDocument extends Record<string, unknown> {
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
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export type MessageDeliveryStatus =
  | 'received'
  | 'generated'
  | 'sent'
  | 'simulated_sent'
  | 'blocked_unauthorized_channel'
  | 'failed'
  | 'skipped';

export interface MessageDocument extends Record<string, unknown> {
  id: string;
  conversationId: string;
  externalEventId?: string;
  replyToEventId?: string;
  idempotencyKey?: string;
  direction: 'inbound' | 'outbound';
  senderId: string;
  senderName: string;
  content: string;
  detectedLanguage: SupportedLanguage;
  provider?: AIProviderId;
  modelId?: string;
  fallbackUsed?: boolean;
  latencyMs?: number;
  status: MessageDeliveryStatus;
  isSimulated: boolean;
  errorMessage?: string;
  deliveryReceiptId?: string;
  createdAt: string;
}

export interface AIPersonalityConfig {
  assistantName: string;
  tone: 'friendly' | 'professional' | 'casual' | 'concise';
  customInstructions: string;
  maxReplyCharacters: number;
  replyInSameLanguage: boolean;
}

export interface AISettingsDocument extends Record<string, unknown> {
  id: string;
  primaryProvider: AIProviderId;
  primaryModelId: string;
  fallbackChain: Array<{ provider: AIProviderId; modelId: string }>;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  maxRetries: number;
  contextWindowMessages: number;
  personality: AIPersonalityConfig;
  updatedAt: string;
}

export interface AutomationSettingsDocument extends Record<string, unknown> {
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

export type LogLevel = 'info' | 'warn' | 'error' | 'security';

export interface LogDocument extends Record<string, unknown> {
  id: string;
  level: LogLevel;
  category: string;
  message: string;
  correlationId?: string;
  context?: Record<string, unknown>;
  createdAt: string;
}
