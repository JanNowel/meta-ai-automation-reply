import { generateId } from '../utils/crypto.js';
import type {
  DeliveryVerificationResult,
  MessagingAdapter,
  MessagingDiagnostics,
  MessagingStatus,
  SendMessageParams,
  SendMessageResult
} from './messaging.adapter.js';

const MOCK_NOTICE =
  'DEVELOPMENT SIMULATION ONLY — NOT REAL FACEBOOK MESSENGER. Events and replies processed through this adapter are local mock simulations for testing the NVIDIA AI engine and automation controls.';

export class MockMessagingAdapter implements MessagingAdapter {
  public readonly id = 'mock-dev' as const;
  public readonly displayName = 'Mock Development Simulator (NOT Real Facebook)';
  public readonly isMock = true;
  public readonly isOfficialPersonalMessenger = false;

  private connected = false;
  private deliveredKeys = new Map<string, { receiptId: string; sentAt: string; recipientId: string; content: string }>();
  private recentErrors: string[] = [];
  private forceNextFailure = false;
  private forceUnknownDelivery = false;

  public setForceNextFailure(flag: boolean): void {
    this.forceNextFailure = flag;
  }

  public setForceUnknownDelivery(flag: boolean): void {
    this.forceUnknownDelivery = flag;
  }

  public getSentLog(): Array<{ idempotencyKey: string; receiptId: string; recipientId: string; content: string }> {
    return Array.from(this.deliveredKeys.entries()).map(([idempotencyKey, v]) => ({
      idempotencyKey,
      receiptId: v.receiptId,
      recipientId: v.recipientId,
      content: v.content
    }));
  }

  public resetForTests(): void {
    this.deliveredKeys.clear();
    this.recentErrors = [];
    this.forceNextFailure = false;
    this.forceUnknownDelivery = false;
    this.connected = false;
  }

  public getStatus(): MessagingStatus {
    return {
      provider: this.id,
      displayName: this.displayName,
      connected: this.connected,
      authorized: false,
      isOfficialPersonalMessenger: false,
      isMock: true,
      canAutoSend: this.connected,
      complianceNotice: MOCK_NOTICE,
      lastError: this.recentErrors[0],
      updatedAt: new Date().toISOString()
    };
  }

  public getDiagnostics(): MessagingDiagnostics {
    return {
      provider: this.id,
      status: this.getStatus(),
      officialPersonalMessengerApiAvailable: false,
      metaPolicySummary: MOCK_NOTICE,
      prohibitedMethodsAvoided: [
        'Does not contact Facebook servers',
        'Clearly marks every simulated message with isSimulated=true'
      ],
      capabilities: {
        receiveMessages: this.connected,
        autoSendMessages: this.connected,
        deliveryVerification: true,
        webhookSignatureVerification: false
      },
      recentErrors: [...this.recentErrors],
      checkedAt: new Date().toISOString()
    };
  }

  public async connect(): Promise<MessagingStatus> {
    this.connected = true;
    return this.getStatus();
  }

  public async disconnect(): Promise<MessagingStatus> {
    this.connected = false;
    return this.getStatus();
  }

  public async sendMessage(params: SendMessageParams): Promise<SendMessageResult> {
    if (!this.connected) {
      const error = 'Mock development adapter is currently disconnected';
      this.recentErrors.unshift(error);
      return {
        success: false,
        status: 'failed',
        isSimulated: true,
        error
      };
    }

    const existing = this.deliveredKeys.get(params.idempotencyKey);
    if (existing) {
      return {
        success: true,
        deliveryReceiptId: existing.receiptId,
        status: 'simulated_sent',
        isSimulated: true
      };
    }

    if (params.simulateFailure || this.forceNextFailure) {
      this.forceNextFailure = false;
      const error = 'Simulated messaging delivery failure in mock adapter';
      this.recentErrors.unshift(error);
      this.recentErrors = this.recentErrors.slice(0, 20);
      return {
        success: false,
        status: 'failed',
        isSimulated: true,
        error,
        deliveryUnknown: this.forceUnknownDelivery
      };
    }

    const receiptId = generateId('mock_rcpt');
    this.deliveredKeys.set(params.idempotencyKey, {
      receiptId,
      sentAt: new Date().toISOString(),
      recipientId: params.recipientId,
      content: params.content
    });

    return {
      success: true,
      deliveryReceiptId: receiptId,
      status: 'simulated_sent',
      isSimulated: true
    };
  }

  public async verifyDeliveryStatus(idempotencyKey: string): Promise<DeliveryVerificationResult> {
    if (this.forceUnknownDelivery) {
      return {
        supported: true,
        delivered: 'unknown',
        checkedAt: new Date().toISOString()
      };
    }
    const existing = this.deliveredKeys.get(idempotencyKey);
    return {
      supported: true,
      delivered: Boolean(existing),
      deliveryReceiptId: existing?.receiptId,
      checkedAt: new Date().toISOString()
    };
  }

  public async testConnection(): Promise<{
    ok: boolean;
    isSimulated: boolean;
    message: string;
    diagnostics: MessagingDiagnostics;
  }> {
    return {
      ok: this.connected,
      isSimulated: true,
      message: this.connected
        ? 'Mock development simulator is active (SIMULATED ONLY — NOT real Facebook Messenger).'
        : 'Mock development simulator is disconnected. Connect it to run local pipeline simulations.',
      diagnostics: this.getDiagnostics()
    };
  }
}
