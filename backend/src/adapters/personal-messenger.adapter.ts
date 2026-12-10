import type {
  DeliveryVerificationResult,
  MessagingAdapter,
  MessagingDiagnostics,
  MessagingStatus,
  SendMessageParams,
  SendMessageResult
} from './messaging.adapter.js';

const META_PERSONAL_MESSENGER_NOTICE =
  'BLOCKED BY META PLATFORM POLICY: Meta does not provide an official Messenger API for personal Facebook profiles. Only Facebook Business Pages and Instagram Professional accounts have official Messenger API endpoints. This assistant does not scrape inboxes, extract browser cookies, automate login flows, or silently switch to a Facebook Business Page.';

const PROHIBITED_METHODS_AVOIDED = [
  'Facebook password harvesting or credential login automation',
  'Browser session cookie (c_user / xs) extraction or replay',
  'Headless browser scraping of private Messenger inboxes',
  'CAPTCHA or checkpoint challenge bypass',
  'Silently replacing personal profile Messenger with a Facebook Business Page chatbot'
];

export class PersonalMessengerComplianceAdapter implements MessagingAdapter {
  public readonly id = 'personal-messenger' as const;
  public readonly displayName = 'Personal Facebook Messenger (Compliance Guard)';
  public readonly isMock = false;
  public readonly isOfficialPersonalMessenger = true;
  private recentErrors: string[] = [];

  public getStatus(): MessagingStatus {
    return {
      provider: this.id,
      displayName: this.displayName,
      connected: false,
      authorized: false,
      isOfficialPersonalMessenger: true,
      isMock: false,
      canAutoSend: false,
      complianceNotice: META_PERSONAL_MESSENGER_NOTICE,
      lastError: 'No official authorized Meta Personal Profile Messenger API is available.',
      updatedAt: new Date().toISOString()
    };
  }

  public getDiagnostics(): MessagingDiagnostics {
    return {
      provider: this.id,
      status: this.getStatus(),
      officialPersonalMessengerApiAvailable: false,
      metaPolicySummary: META_PERSONAL_MESSENGER_NOTICE,
      prohibitedMethodsAvoided: PROHIBITED_METHODS_AVOIDED,
      capabilities: {
        receiveMessages: false,
        autoSendMessages: false,
        deliveryVerification: false,
        webhookSignatureVerification: false
      },
      recentErrors: [...this.recentErrors],
      checkedAt: new Date().toISOString()
    };
  }

  public async connect(): Promise<MessagingStatus> {
    const message =
      'Connection refused by compliance guard: Meta provides no official authorized API for personal Facebook Messenger profiles.';
    this.recentErrors.unshift(`${new Date().toISOString()} — ${message}`);
    this.recentErrors = this.recentErrors.slice(0, 20);
    return this.getStatus();
  }

  public async disconnect(): Promise<MessagingStatus> {
    return this.getStatus();
  }

  public async sendMessage(_params: SendMessageParams): Promise<SendMessageResult> {
    const message =
      'Cannot send reply to personal Facebook Messenger: no official authorized personal-profile API exists.';
    this.recentErrors.unshift(`${new Date().toISOString()} — ${message}`);
    this.recentErrors = this.recentErrors.slice(0, 20);
    return {
      success: false,
      status: 'blocked_unauthorized_channel',
      isSimulated: false,
      error: message
    };
  }

  public async verifyDeliveryStatus(_idempotencyKey: string): Promise<DeliveryVerificationResult> {
    return {
      supported: false,
      delivered: false,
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
      ok: false,
      isSimulated: false,
      message: META_PERSONAL_MESSENGER_NOTICE,
      diagnostics: this.getDiagnostics()
    };
  }
}
