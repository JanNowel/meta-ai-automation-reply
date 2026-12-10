import type { IncomingMessagingEvent, SendMessageResult } from '../adapters/messaging.adapter.js';
import { messagingRegistry, type MessagingRegistry } from '../adapters/messaging.registry.js';
import { getDatabase } from '../config/firebase.js';
import { ConversationModel, MessageModel, SettingsModel } from '../models/repositories.js';
import type { ConversationDocument, MessageDocument } from '../models/types.js';
import { socketHub } from '../sockets/socketHub.js';
import { generateId, sha256, sleep } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';
import { aiRouterService, type AIRouterService } from './aiRouter.service.js';
import { buildConversationPrompt, validateAndSanitizeReply } from './conversationIntelligence.service.js';
import { detectLanguage } from './language.service.js';

export interface ProcessEventResult {
  status:
    | 'replied'
    | 'simulated_replied'
    | 'duplicate_ignored'
    | 'blocked_contact'
    | 'automation_disabled'
    | 'emergency_stopped'
    | 'rate_limited'
    | 'connector_unavailable'
    | 'blocked_unauthorized_channel'
    | 'generation_failed'
    | 'delivery_failed';
  conversation?: ConversationDocument;
  inboundMessage?: MessageDocument;
  outboundMessage?: MessageDocument;
  reason?: string;
}

export class AutomationEngineService {
  constructor(
    private readonly router: AIRouterService = aiRouterService,
    private readonly registry: MessagingRegistry = messagingRegistry
  ) {}

  public async processIncomingEvent(event: IncomingMessagingEvent): Promise<ProcessEventResult> {
    const db = getDatabase();
    const inboundKey = `in_${sha256(`${event.channel}:${event.eventId}`)}`;
    const claim = await db.claimIdempotencyKey(inboundKey, {
      type: 'inbound_event',
      eventId: event.eventId,
      channel: event.channel
    });

    if (!claim.claimed) {
      await logger.warn('automation', 'Duplicate incoming messaging event ignored', {
        eventId: event.eventId,
        channel: event.channel
      });
      return {
        status: 'duplicate_ignored',
        reason: 'Incoming event already processed (idempotency guard)'
      };
    }

    const existingEvent = await MessageModel.findByExternalEventId(event.eventId);
    if (existingEvent) {
      return {
        status: 'duplicate_ignored',
        reason: 'Incoming event ID already stored'
      };
    }

    const detection = detectLanguage(event.content);
    const now = new Date().toISOString();

    let conversation = await ConversationModel.findByContact(event.senderId, event.channel);
    let isNewConversation = false;

    if (!conversation) {
      isNewConversation = true;
      conversation = await ConversationModel.upsert({
        id: generateId('conv'),
        contactId: event.senderId,
        contactName: event.senderName,
        channel: event.channel,
        isSimulated: event.isSimulated,
        detectedLanguage: detection.language,
        lastMessagePreview: event.content.slice(0, 140),
        lastMessageAt: now,
        messageCount: 1,
        blocked: false,
        metadata: event.metadata,
        createdAt: now,
        updatedAt: now
      });
      socketHub.emit('conversation:new', conversation);
    } else {
      conversation =
        (await ConversationModel.update(conversation.id, {
          contactName: event.senderName,
          detectedLanguage: detection.language,
          lastMessagePreview: event.content.slice(0, 140),
          lastMessageAt: now,
          messageCount: conversation.messageCount + 1
        })) ?? conversation;
    }

    const inboundMessage = await MessageModel.create({
      id: generateId('msg'),
      conversationId: conversation.id,
      externalEventId: event.eventId,
      direction: 'inbound',
      senderId: event.senderId,
      senderName: event.senderName,
      content: event.content,
      detectedLanguage: detection.language,
      status: 'received',
      isSimulated: event.isSimulated,
      createdAt: now
    });

    socketHub.emit('message:received', {
      conversation,
      message: inboundMessage
    });

    const automation = await SettingsModel.getAutomationSettings();

    if (automation.emergencyStopped) {
      await logger.warn('automation', 'Skipped automated reply due to active emergency stop', {
        eventId: event.eventId,
        reason: automation.emergencyStopReason
      });
      return {
        status: 'emergency_stopped',
        conversation,
        inboundMessage,
        reason: automation.emergencyStopReason || 'Emergency stop is active'
      };
    }

    if (!automation.enabled) {
      await logger.info('automation', 'Automation is disabled; inbound message stored without reply', {
        eventId: event.eventId
      });
      return {
        status: 'automation_disabled',
        conversation,
        inboundMessage,
        reason: 'Automation is currently disabled'
      };
    }

    if (conversation.blocked || automation.blockedContactIds.includes(event.senderId)) {
      await logger.info('automation', 'Blocked contact message ignored by automation', {
        senderId: event.senderId,
        eventId: event.eventId
      });
      return {
        status: 'blocked_contact',
        conversation,
        inboundMessage,
        reason: 'Contact is blocked from automated replies'
      };
    }

    const oneHourAgo = new Date(Date.now() - 3600_000).toISOString();
    const recentOutboundCount = await MessageModel.countOutboundSince(conversation.id, oneHourAgo);
    if (recentOutboundCount >= automation.maxRepliesPerContactPerHour) {
      await logger.warn('automation', 'Loop protection rate limit reached for contact', {
        senderId: event.senderId,
        recentOutboundCount,
        limit: automation.maxRepliesPerContactPerHour
      });
      return {
        status: 'rate_limited',
        conversation,
        inboundMessage,
        reason: 'Per-contact hourly reply limit reached (loop prevention)'
      };
    }

    const outgoingIdempotencyKey = `out_${sha256(`${event.channel}:${event.eventId}`)}`;
    const outClaim = await db.claimIdempotencyKey(outgoingIdempotencyKey, {
      type: 'outbound_reply',
      replyToEventId: event.eventId,
      conversationId: conversation.id
    });

    if (!outClaim.claimed) {
      await logger.warn('automation', 'Duplicate outgoing response prevented by idempotency key', {
        eventId: event.eventId
      });
      return {
        status: 'duplicate_ignored',
        conversation,
        inboundMessage,
        reason: 'Duplicate outgoing response prevented'
      };
    }

    const existingReply = await MessageModel.findOutboundForEvent(event.eventId);
    if (existingReply) {
      return {
        status: 'duplicate_ignored',
        conversation,
        inboundMessage,
        outboundMessage: existingReply,
        reason: 'Reply already exists for this incoming event'
      };
    }

    if (automation.autoReplyDelayMs > 0) {
      await sleep(Math.min(automation.autoReplyDelayMs, 5000));
    }

    const aiSettings = await SettingsModel.getAISettings();
    const promptContext = await buildConversationPrompt({
      incomingText: event.content,
      conversationId: conversation.id
    });

    let generatedContent: string;
    let providerUsed: MessageDocument['provider'];
    let modelUsed: string;
    let fallbackUsed: boolean;
    let latencyMs: number;

    try {
      const result = await this.router.generateWithFallback({
        messages: promptContext.messages,
        temperature: aiSettings.temperature,
        maxTokens: aiSettings.maxTokens,
        allowFallback: true
      });

      const validation = validateAndSanitizeReply(
        result.content,
        aiSettings.personality.maxReplyCharacters
      );
      if (!validation.valid) {
        throw new Error(validation.reason || 'AI response failed safety validation');
      }

      generatedContent = validation.content;
      providerUsed = result.provider;
      modelUsed = result.modelId;
      fallbackUsed = result.fallbackUsed;
      latencyMs = result.latencyMs;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'AI generation failed';
      const failedMsg = await MessageModel.create({
        id: generateId('msg'),
        conversationId: conversation.id,
        replyToEventId: event.eventId,
        idempotencyKey: outgoingIdempotencyKey,
        direction: 'outbound',
        senderId: 'assistant',
        senderName: aiSettings.personality.assistantName,
        content: '',
        detectedLanguage: detection.language,
        status: 'failed',
        isSimulated: event.isSimulated,
        errorMessage,
        createdAt: new Date().toISOString()
      });

      socketHub.emit('message:failed', {
        conversationId: conversation.id,
        message: failedMsg,
        error: errorMessage
      });

      await logger.error('automation', 'AI response generation failed', {
        conversationId: conversation.id,
        eventId: event.eventId,
        error: errorMessage
      });

      return {
        status: 'generation_failed',
        conversation,
        inboundMessage,
        outboundMessage: failedMsg,
        reason: errorMessage
      };
    }

    let outboundMessage = await MessageModel.create({
      id: generateId('msg'),
      conversationId: conversation.id,
      replyToEventId: event.eventId,
      idempotencyKey: outgoingIdempotencyKey,
      direction: 'outbound',
      senderId: 'assistant',
      senderName: aiSettings.personality.assistantName,
      content: generatedContent,
      detectedLanguage: detection.language,
      provider: providerUsed,
      modelId: modelUsed,
      fallbackUsed,
      latencyMs,
      status: 'generated',
      isSimulated: event.isSimulated,
      createdAt: new Date().toISOString()
    });

    socketHub.emit('message:generated', {
      conversationId: conversation.id,
      message: outboundMessage
    });

    const adapter = this.registry.getAdapter(event.channel);
    const adapterStatus = adapter.getStatus();

    if (adapter.id === 'personal-messenger') {
      outboundMessage =
        (await MessageModel.update(outboundMessage.id, {
          status: 'blocked_unauthorized_channel',
          errorMessage: adapterStatus.complianceNotice
        })) ?? outboundMessage;

      socketHub.emit('message:failed', {
        conversationId: conversation.id,
        message: outboundMessage,
        error: adapterStatus.complianceNotice
      });

      return {
        status: 'blocked_unauthorized_channel',
        conversation,
        inboundMessage,
        outboundMessage,
        reason: adapterStatus.complianceNotice
      };
    }

    if (!adapterStatus.connected || !adapterStatus.canAutoSend) {
      const reason = `Messaging connector (${adapter.id}) is unavailable or disconnected`;
      outboundMessage =
        (await MessageModel.update(outboundMessage.id, {
          status: 'failed',
          errorMessage: reason
        })) ?? outboundMessage;

      socketHub.emit('message:failed', {
        conversationId: conversation.id,
        message: outboundMessage,
        error: reason
      });

      return {
        status: 'connector_unavailable',
        conversation,
        inboundMessage,
        outboundMessage,
        reason
      };
    }

    if (adapter.isMock && !automation.allowMockAutoSend) {
      const reason = 'Mock auto-send is disabled in automation settings';
      outboundMessage =
        (await MessageModel.update(outboundMessage.id, {
          status: 'skipped',
          errorMessage: reason
        })) ?? outboundMessage;
      return {
        status: 'connector_unavailable',
        conversation,
        inboundMessage,
        outboundMessage,
        reason
      };
    }

    const sendResult = await this.deliverSafely(adapter, {
      recipientId: event.senderId,
      content: generatedContent,
      idempotencyKey: outgoingIdempotencyKey,
      conversationId: conversation.id,
      simulateFailure: event.simulateDeliveryFailure
    });

    if (!sendResult.success) {
      outboundMessage =
        (await MessageModel.update(outboundMessage.id, {
          status: sendResult.status,
          errorMessage: sendResult.error ?? 'Message delivery failed'
        })) ?? outboundMessage;

      socketHub.emit('message:failed', {
        conversationId: conversation.id,
        message: outboundMessage,
        error: sendResult.error
      });

      await logger.error('messaging', 'Outbound message delivery failed', {
        conversationId: conversation.id,
        channel: adapter.id,
        error: sendResult.error,
        deliveryUnknown: sendResult.deliveryUnknown
      });

      return {
        status: 'delivery_failed',
        conversation,
        inboundMessage,
        outboundMessage,
        reason: sendResult.error
      };
    }

    outboundMessage =
      (await MessageModel.update(outboundMessage.id, {
        status: sendResult.status,
        deliveryReceiptId: sendResult.deliveryReceiptId
      })) ?? outboundMessage;

    conversation =
      (await ConversationModel.update(conversation.id, {
        lastMessagePreview: generatedContent.slice(0, 140),
        lastMessageAt: new Date().toISOString(),
        messageCount: conversation.messageCount + 1
      })) ?? conversation;

    socketHub.emit('message:sent', {
      conversation,
      message: outboundMessage
    });

    await logger.info('automation', 'Autonomous reply processed', {
      conversationId: conversation.id,
      provider: providerUsed,
      modelId: modelUsed,
      fallbackUsed,
      isSimulated: sendResult.isSimulated,
      isNewConversation
    });

    return {
      status: sendResult.isSimulated ? 'simulated_replied' : 'replied',
      conversation,
      inboundMessage,
      outboundMessage
    };
  }

  private async deliverSafely(
    adapter: ReturnType<MessagingRegistry['getAdapter']>,
    params: {
      recipientId: string;
      content: string;
      idempotencyKey: string;
      conversationId: string;
      simulateFailure?: boolean;
    }
  ): Promise<SendMessageResult> {
    const preCheck = await adapter.verifyDeliveryStatus(params.idempotencyKey);
    if (preCheck.supported && preCheck.delivered === true) {
      return {
        success: true,
        deliveryReceiptId: preCheck.deliveryReceiptId,
        status: adapter.isMock ? 'simulated_sent' : 'sent',
        isSimulated: adapter.isMock
      };
    }

    const attempt = await adapter.sendMessage(params);
    if (attempt.success) {
      return attempt;
    }

    if (attempt.deliveryUnknown) {
      const verify = await adapter.verifyDeliveryStatus(params.idempotencyKey);
      if (verify.supported && verify.delivered === true) {
        return {
          success: true,
          deliveryReceiptId: verify.deliveryReceiptId,
          status: adapter.isMock ? 'simulated_sent' : 'sent',
          isSimulated: adapter.isMock
        };
      }
      return {
        ...attempt,
        error: `${attempt.error ?? 'Delivery failed'} (retry skipped because delivery status is unknown)`
      };
    }

    return attempt;
  }
}

export const automationEngine = new AutomationEngineService();
