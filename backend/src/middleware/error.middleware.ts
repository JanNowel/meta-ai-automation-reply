import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError, DatabaseUnavailableError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { generateId } from '../utils/crypto.js';

export function attachCorrelationId(req: Request, res: Response, next: NextFunction): void {
  const headerId = req.headers['x-correlation-id'];
  const correlationId = typeof headerId === 'string' && headerId.trim() ? headerId.trim() : generateId('req');
  req.correlationId = correlationId;
  res.setHeader('X-Correlation-Id', correlationId);
  next();
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} does not exist`
    }
  });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message
        }))
      }
    });
    return;
  }

  if (err instanceof DatabaseUnavailableError) {
    void logger.error('database', err.message, { path: req.originalUrl }, req.correlationId);
    res.status(503).json({
      error: {
        code: err.code,
        message: err.message
      }
    });
    return;
  }

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      void logger.error('server', err.message, { code: err.code, path: req.originalUrl }, req.correlationId);
    }
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details
      }
    });
    return;
  }

  const message = err instanceof Error ? err.message : 'Unexpected internal error';
  void logger.error('server', message, { path: req.originalUrl }, req.correlationId);
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred'
    }
  });
}
