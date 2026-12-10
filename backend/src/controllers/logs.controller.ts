import type { NextFunction, Request, Response } from 'express';
import { LogModel } from '../models/repositories.js';
import { AppError } from '../utils/errors.js';

export const logsController = {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const limitRaw = Number(req.query.limit ?? 100);
      const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 500) : 100;
      const level = typeof req.query.level === 'string' && req.query.level ? req.query.level : undefined;
      const logs = await LogModel.list(limit, level);
      res.json({ logs });
    } catch (err) {
      next(err);
    }
  },

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = String(req.params.id ?? '');
      const log = await LogModel.findById(id);
      if (!log) {
        throw new AppError('Log entry not found', 404, 'LOG_NOT_FOUND');
      }
      res.json({ log });
    } catch (err) {
      next(err);
    }
  }
};
