import type { NextFunction, Request, Response } from 'express';
import { messagingRegistry } from '../adapters/messaging.registry.js';
import { config } from '../config/env.js';
import { ConversationModel } from '../models/repositories.js';
import type { MessagingProviderId } from '../models/types.js';
import { automationEngine } from '../services/automationEngine.service.js';
import { generateId, verifyHmacSignature } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export const messagingController = {
  async status(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const active = messagingRegistry.getActiveAdapter();
      res.json({
        status: active.getStatus(),
        availableProviders: [
          messagingRegistry.getAdapter('personal-messenger').getStatus(),
          messagingRegistry.getAdapter('facebook-page').getStatus(),
          messagingRegistry.getAdapter('mock-dev').getStatus(),
          messagingRegistry.getAdapter('authorized-webhook').getStatus()
        ]
      });
    } catch (err) {
      next(err);
    }
  },

  async connect(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { provider, webhookUrl } = req.body as {
        provider: MessagingProviderId;
        webhookUrl?: string;
      };
      const status = await messagingRegistry.connectProvider(provider, { webhookUrl });
      await logger.info('messaging', `Messaging connect requested for ${provider}`, {
        connected: status.connected,
        authorized: status.authorized,
        isMock: status.isMock
      });
      res.json({ status });
    } catch (err) {
      next(err);
    }
  },

  async disconnect(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const status = await messagingRegistry.disconnectActive();
      await logger.info('messaging', `Messaging adapter disconnected (${status.provider})`);
      res.json({ status });
    } catch (err) {
      next(err);
    }
  },

  async test(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const active = messagingRegistry.getActiveAdapter();
      const result = await active.testConnection();
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async diagnostics(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const active = messagingRegistry.getActiveAdapter();
      res.json({ diagnostics: active.getDiagnostics() });
    } catch (err) {
      next(err);
    }
  },

  async injectMockEvent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = req.body as {
        eventId?: string;
        senderId: string;
        senderName: string;
        content: string;
        simulateDeliveryFailure?: boolean;
      };

      const result = await automationEngine.processIncomingEvent({
        eventId: body.eventId ?? generateId('mock_evt'),
        senderId: body.senderId,
        senderName: body.senderName,
        content: body.content,
        channel: 'mock-dev',
        isSimulated: true,
        receivedAt: new Date().toISOString(),
        simulateDeliveryFailure: body.simulateDeliveryFailure,
        metadata: {
          simulationNotice: 'MOCK DEVELOPMENT EVENT — NOT REAL FACEBOOK MESSENGER'
        }
      });

      res.json({
        isSimulated: true,
        simulationNotice: 'MOCK DEVELOPMENT EVENT — NOT REAL FACEBOOK MESSENGER',
        result
      });
    } catch (err) {
      next(err);
    }
  },

  async receiveAuthorizedWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const secret = process.env.MESSAGING_WEBHOOK_SECRET ?? config.messaging.webhookSecret;
      const signature = req.headers['x-webhook-signature'];
      const rawBody = JSON.stringify(req.body ?? {});

      if (!secret || typeof signature !== 'string' || !verifyHmacSignature(rawBody, signature, secret)) {
        await logger.security('messaging', 'Rejected webhook event with invalid HMAC signature');
        throw new AppError('Invalid webhook signature', 401, 'INVALID_WEBHOOK_SIGNATURE');
      }

      const { eventId, senderId, senderName, content } = req.body as {
        eventId?: string;
        senderId?: string;
        senderName?: string;
        content?: string;
      };

      if (!senderId || !content) {
        throw new AppError('Webhook payload requires senderId and content', 400, 'VALIDATION_ERROR');
      }

      const result = await automationEngine.processIncomingEvent({
        eventId: eventId ?? generateId('wh_evt'),
        senderId,
        senderName: senderName ?? senderId,
        content,
        channel: 'authorized-webhook',
        isSimulated: false,
        receivedAt: new Date().toISOString()
      });

      res.json({ result });
    } catch (err) {
      next(err);
    }
  },

  verifyFacebookPageWebhook(req: Request, res: Response): void {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expectedToken = (process.env.META_VERIFY_TOKEN ?? config.facebookPage.verifyToken).trim();

    if (mode === 'subscribe' && expectedToken && token === expectedToken && typeof challenge === 'string') {
      void logger.info('messaging', 'Meta Facebook Page webhook verified successfully');
      res.status(200).send(challenge);
      return;
    }

    void logger.security('messaging', 'Rejected Meta webhook verification challenge');
    res.sendStatus(403);
  },

  async receiveFacebookPageWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const appSecret = (process.env.META_APP_SECRET ?? config.facebookPage.appSecret).trim();
      const signature = req.headers['x-hub-signature-256'];
      const rawBuf = (req as Request & { rawBody?: Buffer }).rawBody;
      const rawPayload = rawBuf ? rawBuf.toString('utf8') : JSON.stringify(req.body ?? {});

      if (!appSecret || typeof signature !== 'string' || !verifyHmacSignature(rawPayload, signature, appSecret)) {
        await logger.security('messaging', 'Rejected Meta Facebook Page webhook with invalid X-Hub-Signature-256');
        throw new AppError('Invalid Meta webhook signature', 401, 'INVALID_META_SIGNATURE');
      }

      const body = req.body as {
        object?: string;
        entry?: Array<{
          id?: string;
          messaging?: Array<{
            sender?: { id?: string };
            recipient?: { id?: string };
            timestamp?: number;
            message?: {
              mid?: string;
              text?: string;
              is_echo?: boolean;
            };
          }>;
        }>;
      };

      if (body.object !== 'page') {
        res.status(200).json({ received: true, processed: 0 });
        return;
      }

      await logger.info('messaging', 'Received verified Meta Facebook Page webhook event', {
        entries: body.entry?.length ?? 0
      });

      const fbAdapter = messagingRegistry.getFacebookPageAdapter();
      const results: Array<{ eventId: string; status: string }> = [];

      for (const entry of body.entry ?? []) {
        for (const event of entry.messaging ?? []) {
          if (event.message?.is_echo) {
            continue;
          }
          const senderId = event.sender?.id;
          const text = event.message?.text?.trim();
          if (!senderId || !text) {
            continue;
          }
          const eventId = event.message?.mid || generateId('fb_mid');
          void fbAdapter.sendTypingIndicator(senderId);

          const existingConv = await ConversationModel.findByContact(senderId, 'facebook-page');
          const senderName = existingConv?.contactName || (await fbAdapter.fetchSenderName(senderId));

          const processed = await automationEngine.processIncomingEvent({
            eventId,
            senderId,
            senderName,
            content: text,
            channel: 'facebook-page',
            isSimulated: false,
            receivedAt: event.timestamp ? new Date(event.timestamp).toISOString() : new Date().toISOString(),
            metadata: {
              pageId: entry.id || event.recipient?.id
            }
          });

          results.push({ eventId, status: processed.status });
        }
      }

      res.status(200).json({ received: true, processed: results.length, results });
    } catch (err) {
      next(err);
    }
  }
};
