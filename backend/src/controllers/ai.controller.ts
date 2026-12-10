import type { NextFunction, Request, Response } from 'express';
import { SettingsModel } from '../models/repositories.js';
import type { AIProviderId, AISettingsDocument } from '../models/types.js';
import { aiRouterService } from '../services/aiRouter.service.js';
import { buildConversationPrompt, validateAndSanitizeReply } from '../services/conversationIntelligence.service.js';
import { socketHub } from '../sockets/socketHub.js';
import { logger } from '../utils/logger.js';

export const aiController = {
  async listModels(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await aiRouterService.listAllModels();
      res.json(data);
    } catch (err) {
      next(err);
    }
  },

  async getSettings(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const settings = await SettingsModel.getAISettings();
      res.json({ settings });
    } catch (err) {
      next(err);
    }
  },

  async updateSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawPatch = req.body as Partial<AISettingsDocument>;
      const patch: Partial<AISettingsDocument> = aiRouterService.isNvidiaOnly()
        ? {
            ...rawPatch,
            primaryProvider: 'nvidia',
            ...(rawPatch.fallbackChain !== undefined
              ? { fallbackChain: rawPatch.fallbackChain.filter((item) => item.provider === 'nvidia') }
              : {})
          }
        : rawPatch;
      const previous = await SettingsModel.getAISettings();
      const updated = await SettingsModel.saveAISettings(patch);

      if (
        previous.primaryProvider !== updated.primaryProvider ||
        previous.primaryModelId !== updated.primaryModelId
      ) {
        socketHub.emit('ai:model_changed', {
          provider: updated.primaryProvider,
          modelId: updated.primaryModelId,
          updatedAt: updated.updatedAt
        });
      }

      await logger.info('ai', 'AI settings updated', {
        primaryProvider: updated.primaryProvider,
        primaryModelId: updated.primaryModelId
      });

      res.json({ settings: updated });
    } catch (err) {
      next(err);
    }
  },

  async generate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = req.body as {
        message: string;
        conversationId?: string;
        provider?: AIProviderId;
        modelId?: string;
        systemPrompt?: string;
        temperature?: number;
        maxTokens?: number;
      };

      const settings = await SettingsModel.getAISettings();
      const prompt = await buildConversationPrompt({
        incomingText: body.message,
        conversationId: body.conversationId,
        overrideSystemPrompt: body.systemPrompt
      });

      const generated = await aiRouterService.generateWithFallback({
        messages: prompt.messages,
        preferredProvider: body.provider,
        preferredModelId: body.modelId,
        temperature: body.temperature,
        maxTokens: body.maxTokens,
        allowFallback: true
      });

      const sanitized = validateAndSanitizeReply(
        generated.content,
        settings.personality.maxReplyCharacters
      );

      res.json({
        content: sanitized.valid ? sanitized.content : generated.content,
        provider: generated.provider,
        modelId: generated.modelId,
        fallbackUsed: generated.fallbackUsed,
        latencyMs: generated.latencyMs,
        detectedLanguage: prompt.detection,
        memoryCount: prompt.memoryCount,
        attempts: generated.attempts
      });
    } catch (err) {
      next(err);
    }
  },

  async testConnection(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = req.body as {
        provider?: AIProviderId;
        modelId?: string;
        prompt?: string;
      };
      const settings = await SettingsModel.getAISettings();
      const providerId = body.provider ?? settings.primaryProvider;
      const modelId = body.modelId ?? settings.primaryModelId;

      const result = await aiRouterService.generateWithFallback({
        messages: [
          { role: 'system', content: 'Reply concisely in one short sentence confirming the model is ready.' },
          { role: 'user', content: body.prompt ?? 'Ping check: respond with OK.' }
        ],
        preferredProvider: providerId,
        preferredModelId: modelId,
        maxTokens: 512,
        allowFallback: false
      });

      res.json({
        ok: true,
        provider: result.provider,
        modelId: result.modelId,
        latencyMs: result.latencyMs,
        sampleResponse: result.content
      });
    } catch (err) {
      next(err);
    }
  }
};
