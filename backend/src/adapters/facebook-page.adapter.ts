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

const FACEBOOK_PAGE_NOTICE =
  'OFFICIAL META FACEBOOK PAGE MESSENGER API (Explicitly Enabled): Sends and receives messages for your authorized Facebook Business Page via Graph API. This is separate from a personal Facebook profile inbox.';

interface MetaGraphError {
  error?: {
    message?: string;
    code?: number;
  };
}

interface MetaMeResponse extends MetaGraphError {
  id?: string;
  name?: string;
}

interface MetaSendResponse extends MetaGraphError {
  recipient_id?: string;
  message_id?: string;
}

export class FacebookPageMessengerAdapter implements MessagingAdapter {
  public readonly id = 'facebook-page' as const;
  public readonly displayName = 'Facebook Page Messenger (Official Meta Graph API)';
  public readonly isMock = false;
  public readonly isOfficialPersonalMessenger = false;

  private connected = false;
  private pageName = '';
  private verifiedPageId = '';
  private recentErrors: string[] = [];

  private getToken(): string {
    return (process.env.META_PAGE_ACCESS_TOKEN ?? config.facebookPage.pageAccessToken).trim();
  }

  private getAppSecret(): string {
    return (process.env.META_APP_SECRET ?? config.facebookPage.appSecret).trim();
  }

  private getVerifyToken(): string {
    return (process.env.META_VERIFY_TOKEN ?? config.facebookPage.verifyToken).trim();
  }

  private getGraphVersion(): string {
    return (process.env.META_GRAPH_API_VERSION ?? config.facebookPage.graphApiVersion).trim() || 'v22.0';
  }

  private hasCredentials(): boolean {
    return Boolean(this.getToken() && this.getAppSecret() && this.getVerifyToken());
  }

  private recordError(message: string): void {
    this.recentErrors.unshift(`${new Date().toISOString()} — ${message}`);
    this.recentErrors = this.recentErrors.slice(0, 20);
  }

  public getStatus(): MessagingStatus {
    const authorized = this.hasCredentials();
    const isConnected = this.connected && authorized;
    return {
      provider: this.id,
      displayName: this.pageName
        ? `${this.displayName} — ${this.pageName}`
        : this.displayName,
      connected: isConnected,
      authorized,
      isOfficialPersonalMessenger: false,
      isMock: false,
      canAutoSend: isConnected,
      complianceNotice: FACEBOOK_PAGE_NOTICE,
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
      metaPolicySummary: FACEBOOK_PAGE_NOTICE,
      prohibitedMethodsAvoided: [
        'Uses official Meta Graph API Page Access Token (no personal password or cookies)',
        'Verifies X-Hub-Signature-256 HMAC signature on every incoming webhook',
        'Ignores message.is_echo events to prevent self-reply loops'
      ],
      capabilities: {
        receiveMessages: status.authorized,
        autoSendMessages: status.canAutoSend,
        deliveryVerification: false,
        webhookSignatureVerification: Boolean(this.getAppSecret())
      },
      recentErrors: [...this.recentErrors],
      checkedAt: new Date().toISOString()
    };
  }

  public async connect(): Promise<MessagingStatus> {
    if (!this.hasCredentials()) {
      this.connected = false;
      this.recordError(
        'Missing META_PAGE_ACCESS_TOKEN, META_APP_SECRET, or META_VERIFY_TOKEN in environment variables.'
      );
      return this.getStatus();
    }

    const verified = await this.verifyPageToken();
    if (!verified.ok) {
      this.connected = false;
      this.recordError(verified.error || 'Failed to verify Meta Page Access Token');
      return this.getStatus();
    }

    this.connected = true;
    this.pageName = verified.pageName ?? '';
    this.verifiedPageId = verified.pageId ?? '';
    return this.getStatus();
  }

  public async disconnect(): Promise<MessagingStatus> {
    this.connected = false;
    return this.getStatus();
  }

  private async verifyPageToken(): Promise<{
    ok: boolean;
    pageId?: string;
    pageName?: string;
    error?: string;
  }> {
    const token = this.getToken();
    if (!token) {
      return { ok: false, error: 'META_PAGE_ACCESS_TOKEN is not configured' };
    }
    const version = this.getGraphVersion();
    const configuredPageId = (process.env.META_PAGE_ID ?? config.facebookPage.pageId).trim();

    try {
      const meUrl = `https://graph.facebook.com/${version}/me?fields=id,name`;
      const meRes = await fetchWithTimeout(
        meUrl,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` }
        },
        10000
      );
      const meData = (await meRes.json().catch(() => ({}))) as MetaMeResponse;
      if (meRes.ok && meData.id) {
        return { ok: true, pageId: meData.id, pageName: meData.name };
      }

      if (meData.error?.code === 100) {
        const messengerUrl = `https://graph.facebook.com/${version}/me/messenger_profile?fields=greeting`;
        const msgRes = await fetchWithTimeout(
          messengerUrl,
          {
            method: 'GET',
            headers: { Authorization: `Bearer ${token}` }
          },
          10000
        );
        const msgData = (await msgRes.json().catch(() => ({}))) as MetaGraphError & { data?: unknown[] };
        if (msgRes.ok) {
          return {
            ok: true,
            pageId: configuredPageId || 'verified-messenger-page',
            pageName: 'Facebook Page (Messenger API)'
          };
        }
        return {
          ok: false,
          error: msgData.error?.message || `Meta Messenger API returned HTTP ${msgRes.status}`
        };
      }

      return {
        ok: false,
        error: meData.error?.message || `Meta Graph API returned HTTP ${meRes.status}`
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach Meta Graph API'
      };
    }
  }

  public async fetchSenderName(psid: string): Promise<string> {
    const token = this.getToken();
    if (!token) return `Messenger User ${psid.slice(-4)}`;
    try {
      const url = `https://graph.facebook.com/${this.getGraphVersion()}/${encodeURIComponent(psid)}?fields=first_name,last_name,name`;
      const res = await fetchWithTimeout(
        url,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` }
        },
        5000
      );
      if (!res.ok) return `Messenger User ${psid.slice(-4)}`;
      const data = (await res.json().catch(() => ({}))) as {
        name?: string;
        first_name?: string;
        last_name?: string;
      };
      const fullName =
        data.name || [data.first_name, data.last_name].filter(Boolean).join(' ').trim();
      return fullName || `Messenger User ${psid.slice(-4)}`;
    } catch {
      return `Messenger User ${psid.slice(-4)}`;
    }
  }

  public async sendTypingIndicator(recipientId: string): Promise<void> {
    const token = this.getToken();
    if (!this.connected || !token) return;
    try {
      const url = `https://graph.facebook.com/${this.getGraphVersion()}/me/messages`;
      await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            recipient: { id: recipientId },
            sender_action: 'typing_on'
          })
        },
        3000
      );
    } catch {
      return;
    }
  }

  public async sendMessage(params: SendMessageParams): Promise<SendMessageResult> {
    const token = this.getToken();
    if (!this.connected || !token) {
      const error = 'Facebook Page Messenger adapter is not connected or missing META_PAGE_ACCESS_TOKEN';
      this.recordError(error);
      return {
        success: false,
        status: 'failed',
        isSimulated: false,
        error
      };
    }

    try {
      const url = `https://graph.facebook.com/${this.getGraphVersion()}/me/messages`;
      const res = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            messaging_type: 'RESPONSE',
            recipient: { id: params.recipientId },
            message: { text: params.content }
          })
        },
        15000
      );

      const data = (await res.json().catch(() => ({}))) as MetaSendResponse;
      if (!res.ok) {
        const error = data.error?.message || `Meta Send API returned HTTP ${res.status}`;
        this.recordError(error);
        return {
          success: false,
          status: 'failed',
          isSimulated: false,
          error,
          deliveryUnknown: res.status >= 500
        };
      }

      return {
        success: true,
        deliveryReceiptId: data.message_id ?? params.idempotencyKey,
        status: 'sent',
        isSimulated: false
      };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Meta Send API request failed';
      this.recordError(error);
      return {
        success: false,
        status: 'failed',
        isSimulated: false,
        error,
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
    if (!this.hasCredentials()) {
      return {
        ok: false,
        isSimulated: false,
        message:
          'Configure META_PAGE_ACCESS_TOKEN, META_APP_SECRET, and META_VERIFY_TOKEN in .env first.',
        diagnostics: this.getDiagnostics()
      };
    }
    const check = await this.verifyPageToken();
    if (!check.ok) {
      this.recordError(check.error || 'Page token check failed');
      return {
        ok: false,
        isSimulated: false,
        message: check.error || 'Meta Graph API token verification failed.',
        diagnostics: this.getDiagnostics()
      };
    }
    this.pageName = check.pageName ?? this.pageName;
    this.verifiedPageId = check.pageId ?? this.verifiedPageId;
    return {
      ok: true,
      isSimulated: false,
      message: `Connected to Facebook Page "${check.pageName || 'Unknown'}" (ID: ${check.pageId}).`,
      diagnostics: this.getDiagnostics()
    };
  }

  public getVerifiedPageId(): string {
    return this.verifiedPageId || (process.env.META_PAGE_ID ?? config.facebookPage.pageId);
  }
}
