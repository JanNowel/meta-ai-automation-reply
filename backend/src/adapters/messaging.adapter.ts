import type { MessagingProviderId } from '../models/types.js';

export interface IncomingMessagingEvent {
  eventId: string;
  senderId: string;
  senderName: string;
  content: string;
  channel: MessagingProviderId;
  isSimulated: boolean;
  receivedAt: string;
  simulateDeliveryFailure?: boolean;
  metadata?: Record<string, unknown>;
}

export interface SendMessageParams {
  recipientId: string;
  content: string;
  idempotencyKey: string;
  conversationId: string;
  simulateFailure?: boolean;
}

export interface SendMessageResult {
  success: boolean;
  deliveryReceiptId?: string;
  status: 'sent' | 'simulated_sent' | 'blocked_unauthorized_channel' | 'failed';
  isSimulated: boolean;
  error?: string;
  deliveryUnknown?: boolean;
}

export interface DeliveryVerificationResult {
  supported: boolean;
  delivered: boolean | 'unknown';
  deliveryReceiptId?: string;
  checkedAt: string;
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

export interface MessagingAdapter {
  readonly id: MessagingProviderId;
  readonly displayName: string;
  readonly isMock: boolean;
  readonly isOfficialPersonalMessenger: boolean;
  getStatus(): MessagingStatus;
  getDiagnostics(): MessagingDiagnostics;
  connect(options?: { webhookUrl?: string }): Promise<MessagingStatus>;
  disconnect(): Promise<MessagingStatus>;
  sendMessage(params: SendMessageParams): Promise<SendMessageResult>;
  verifyDeliveryStatus(idempotencyKey: string): Promise<DeliveryVerificationResult>;
  testConnection(): Promise<{ ok: boolean; isSimulated: boolean; message: string; diagnostics: MessagingDiagnostics }>;
}
