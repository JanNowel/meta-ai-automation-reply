import { config } from '../config/env.js';
import type { MessagingProviderId } from '../models/types.js';
import { FacebookPageMessengerAdapter } from './facebook-page.adapter.js';
import type { MessagingAdapter, MessagingStatus } from './messaging.adapter.js';
import { MockMessagingAdapter } from './mock.adapter.js';
import { PersonalMessengerComplianceAdapter } from './personal-messenger.adapter.js';
import { AuthorizedWebhookAdapter } from './webhook.adapter.js';

export class MessagingRegistry {
  private adapters: Map<MessagingProviderId, MessagingAdapter>;
  private activeProvider: MessagingProviderId;
  private statusListeners: Array<(status: MessagingStatus) => void> = [];

  constructor() {
    this.adapters = new Map<MessagingProviderId, MessagingAdapter>([
      ['personal-messenger', new PersonalMessengerComplianceAdapter()],
      ['facebook-page', new FacebookPageMessengerAdapter()],
      ['mock-dev', new MockMessagingAdapter()],
      ['authorized-webhook', new AuthorizedWebhookAdapter()]
    ]);

    const configured = config.messaging.provider as MessagingProviderId;
    this.activeProvider = this.adapters.has(configured) ? configured : 'personal-messenger';
  }

  public onStatusChange(listener: (status: MessagingStatus) => void): void {
    this.statusListeners.push(listener);
  }

  private emitStatus(status: MessagingStatus): void {
    for (const listener of this.statusListeners) {
      listener(status);
    }
  }

  public getActiveAdapter(): MessagingAdapter {
    const adapter = this.adapters.get(this.activeProvider);
    if (!adapter) {
      return this.adapters.get('personal-messenger')!;
    }
    return adapter;
  }

  public getMockAdapter(): MockMessagingAdapter {
    return this.adapters.get('mock-dev') as MockMessagingAdapter;
  }

  public getFacebookPageAdapter(): FacebookPageMessengerAdapter {
    return this.adapters.get('facebook-page') as FacebookPageMessengerAdapter;
  }

  public getAdapter(id: MessagingProviderId): MessagingAdapter {
    const adapter = this.adapters.get(id);
    if (!adapter) {
      return this.adapters.get('personal-messenger')!;
    }
    return adapter;
  }

  public async connectProvider(
    provider: MessagingProviderId,
    options?: { webhookUrl?: string }
  ): Promise<MessagingStatus> {
    this.activeProvider = provider;
    const status = await this.getActiveAdapter().connect(options);
    this.emitStatus(status);
    return status;
  }

  public async disconnectActive(): Promise<MessagingStatus> {
    const status = await this.getActiveAdapter().disconnect();
    this.emitStatus(status);
    return status;
  }
}

export const messagingRegistry = new MessagingRegistry();
