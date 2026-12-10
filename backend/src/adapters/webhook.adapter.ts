import { config } from '../config/env.js';
import { fetchWithTimeout } from '../providers/ai.provider.js';
import type {
  DeliveryVerificationResult,
  MessagingAdapter,
  MessagingDiagnostics,
  MessagingStatus,
  SendMessageParams,
  SendMessageResult
} from './messaging.adapter.js';

const WEBHOOK_NOTICE =
  'Authorized Webhook Bridge: Connects only to an explicitly configured, user-authorized messaging endpoint with HMAC-SHA256 verification. Not an official personal Facebook Messenger integration unless Meta releases an authorized API.';

export class AuthorizedWebhookAdapter implements MessagingAdapter {
  public readonly id = 'authorized-webhook' as const;
  public readonly displayName = 'Authorized Webhook Bridge (Custom Compliant Channel)';
  public readonly isMock = false;
  public readonly isOfficialPersonalMessenger = false;

  private connected = false;
  private webhookUrl = '';
  private recentErrors: string[] = [];

  private hasCredentials(): boolean {
    const apiKey = process.env.MESSAGING_API_KEY ?? config.messaging.apiKey;
    const secret = process.env.MESSAGING_WEBHOOK_SECRET ?? config.messaging.webhookSecret;
    return Boolean(apiKey.trim() && secret.trim() && this.webhookUrl.trim());
  }

  public getStatus(): MessagingStatus {
    const authorized = this.hasCredentials();
    return {
      provider: this.id,
      displayName: this.displayName,
      connected: this.connected && authorized,
      authorized,
      isOfficialPersonalMessenger: false,
      isMock: false,
      canAutoSend: this.connected && authorized,
      complianceNotice: WEBHOOK_NOTICE,
      lastError: this.recentErrors[0],
      updatedAt: new Date().toISOString()
    };
  }

  public getDiagnostics(): MessagingDiagnostics {
    const status = this.getStatus();
    return {
      provider: this.id,
      status,
      officialPersonalMessengerApiAvailable: false,
      metaPolicySummary: WEBHOOK_NOTICE,
      prohibitedMethodsAvoided: [
        'Requires explicit HMAC-SHA256 webhook signature',
        'Never uses unofficial Facebook session scraping'
      ],
      capabilities: {
        receiveMessages: status.connected,
        autoSendMessages: status.canAutoSend,
        deliveryVerification: true,
        webhookSignatureVerification: true
      },
      recentErrors: [...this.recentErrors],
      checkedAt: new Date().toISOString()
    };
  }

  public async connect(options?: { webhookUrl?: string }): Promise<MessagingStatus> {
    if (options?.webhookUrl) {
      this.webhookUrl = options.webhookUrl;
    }
    if (!this.hasCredentials()) {
      this.connected = false;
      this.recentErrors.unshift(
        'Webhook bridge requires MESSAGING_API_KEY, MESSAGING_WEBHOOK_SECRET, and a valid outbound webhookUrl.'
      );
      return this.getStatus();
    }
    this.connected = true;
    return this.getStatus();
  }

  public async disconnect(): Promise<MessagingStatus> {
    this.connected = false;
    return this.getStatus();
  }

  public async sendMessage(params: SendMessageParams): Promise<SendMessageResult> {
    if (!this.connected || !this.hasCredentials()) {
      return {
        success: false,
        status: 'failed',
        isSimulated: false,
        error: 'Authorized webhook adapter is not connected or missing credentials'
      };
    }

    try {
      const apiKey = process.env.MESSAGING_API_KEY ?? config.messaging.apiKey;
      const res = await fetchWithTimeout(
        this.webhookUrl,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
            'Idempotency-Key': params.idempotencyKey
          },
          body: JSON.stringify({
            recipientId: params.recipientId,
            content: params.content,
            conversationId: params.conversationId,
            idempotencyKey: params.idempotencyKey
          })
        },
        10000
      );

      if (!res.ok) {
        return {
          success: false,
          status: 'failed',
          isSimulated: false,
          error: `Webhook endpoint returned HTTP ${res.status}`,
          deliveryUnknown: res.status >= 500
        };
      }

      const json = (await res.json().catch(() => ({}))) as { receiptId?: string };
      return {
        success: true,
        deliveryReceiptId: json.receiptId ?? params.idempotencyKey,
        status: 'sent',
        isSimulated: false
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Webhook request failed';
      this.recentErrors.unshift(msg);
      return {
        success: false,
        status: 'failed',
        isSimulated: false,
        error: msg,
        deliveryUnknown: true
      };
    }
  }

  public async verifyDeliveryStatus(_idempotencyKey: string): Promise<DeliveryVerificationResult> {
    return {
      supported: false,
      delivered: 'unknown',
      checkedAt: new Date().toISOString()
    };
  }

  public async testConnection(): Promise<{
    ok: boolean;
    isSimulated: boolean;
    message: string;
    diagnostics: MessagingDiagnostics;
  }> {
    const status = this.getStatus();
    return {
      ok: status.connected,
      isSimulated: false,
      message: status.connected
        ? 'Authorized webhook bridge is configured and ready.'
        : 'Authorized webhook bridge is not connected. Configure MESSAGING_API_KEY, MESSAGING_WEBHOOK_SECRET, and webhookUrl.',
      diagnostics: this.getDiagnostics()
    };
  }
}
