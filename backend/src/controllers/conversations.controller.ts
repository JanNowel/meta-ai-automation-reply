import type { NextFunction, Request, Response } from 'express';
import { ConversationModel, MessageModel } from '../models/repositories.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export const conversationsController = {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const limitRaw = Number(req.query.limit ?? 50);
      const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 200) : 50;
      const conversations = await ConversationModel.list(limit);
      res.json({ conversations });
    } catch (err) {
      next(err);
    }
  },

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = String(req.params.id ?? '');
      const conversation = await ConversationModel.findById(id);
      if (!conversation) {
        throw new AppError('Conversation not found', 404, 'CONVERSATION_NOT_FOUND');
      }
      res.json({ conversation });
    } catch (err) {
      next(err);
    }
  },

  async getMessages(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = String(req.params.id ?? '');
      const conversation = await ConversationModel.findById(id);
      if (!conversation) {
        throw new AppError('Conversation not found', 404, 'CONVERSATION_NOT_FOUND');
      }
      const limitRaw = Number(req.query.limit ?? 100);
      const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 500) : 100;
      const messages = await MessageModel.listByConversation(id, limit);
      res.json({ conversation, messages });
    } catch (err) {
      next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = String(req.params.id ?? '');
      const removed = await ConversationModel.remove(id);
      if (!removed) {
        throw new AppError('Conversation not found', 404, 'CONVERSATION_NOT_FOUND');
      }
      await logger.info('conversations', 'Deleted conversation and its messages', { conversationId: id });
      res.json({ deleted: true, id });
    } catch (err) {
      next(err);
    }
  }
};
