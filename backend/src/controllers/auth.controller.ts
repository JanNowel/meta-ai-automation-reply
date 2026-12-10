import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import { UserModel } from '../models/repositories.js';
import { signToken } from '../middleware/auth.middleware.js';
import { generateId } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export const authController = {
  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email, name, password } = req.body as { email: string; name: string; password: string };
      const existing = await UserModel.findByEmail(email);
      if (existing) {
        throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
      }

      const existingCount = await UserModel.count();
      const role = existingCount === 0 ? 'admin' : 'operator';
      const passwordHash = await bcrypt.hash(password, 10);
      const now = new Date().toISOString();

      const user = await UserModel.create({
        id: generateId('usr'),
        email: email.toLowerCase().trim(),
        name: name.trim(),
        role,
        passwordHash,
        createdAt: now,
        updatedAt: now
      });

      const token = signToken({ userId: user.id, email: user.email, role: user.role });
      await logger.info('auth', 'Registered dashboard user', { userId: user.id, role: user.role });

      res.status(201).json({
        token,
        user: { id: user.id, email: user.email, name: user.name, role: user.role }
      });
    } catch (err) {
      next(err);
    }
  },

  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email, password } = req.body as { email: string; password: string };
      const user = await UserModel.findByEmail(email);
      if (!user) {
        await logger.security('auth', 'Failed login attempt (unknown email)', { email });
        throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
      }

      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        await logger.security('auth', 'Failed login attempt (wrong password)', { userId: user.id });
        throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
      }

      const token = signToken({ userId: user.id, email: user.email, role: user.role });
      await logger.info('auth', 'Dashboard user logged in', { userId: user.id });

      res.json({
        token,
        user: { id: user.id, email: user.email, name: user.name, role: user.role }
      });
    } catch (err) {
      next(err);
    }
  },

  async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
      }
      const user = await UserModel.findById(req.user.userId);
      if (!user) {
        throw new AppError('User account not found', 404, 'USER_NOT_FOUND');
      }
      res.json({
        user: { id: user.id, email: user.email, name: user.name, role: user.role }
      });
    } catch (err) {
      next(err);
    }
  }
};
