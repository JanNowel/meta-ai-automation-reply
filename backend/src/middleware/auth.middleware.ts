import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export interface AuthPayload {
  userId: string;
  email: string;
  role: 'admin' | 'operator';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
      correlationId?: string;
    }
  }
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET || config.jwtSecret;
  if (!secret || secret.length < 16) {
    throw new AppError('JWT_SECRET is not configured on the server', 500, 'AUTH_CONFIG_ERROR');
  }
  return secret;
}

export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: (process.env.JWT_EXPIRES_IN || config.jwtExpiresIn) as jwt.SignOptions['expiresIn']
  });
}

export function verifyToken(token: string): AuthPayload {
  const decoded = jwt.verify(token, getJwtSecret());
  if (typeof decoded !== 'object' || decoded === null || !('userId' in decoded)) {
    throw new AppError('Invalid authentication token', 401, 'UNAUTHORIZED');
  }
  return decoded as AuthPayload;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    void logger.security('auth', 'Unauthorized API access attempt: missing bearer token', {
      path: req.originalUrl,
      method: req.method,
      ip: req.ip
    });
    next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  try {
    req.user = verifyToken(token);
    next();
  } catch {
    void logger.security('auth', 'Unauthorized API access attempt: invalid or expired token', {
      path: req.originalUrl,
      method: req.method,
      ip: req.ip
    });
    next(new AppError('Invalid or expired authentication token', 401, 'UNAUTHORIZED'));
  }
}

export function requireRole(role: 'admin' | 'operator') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }
    if (role === 'admin' && req.user.role !== 'admin') {
      next(new AppError('Admin authorization required', 403, 'FORBIDDEN'));
      return;
    }
    next();
  };
}
