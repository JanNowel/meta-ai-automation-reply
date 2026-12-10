import type { NextFunction, Request, Response } from 'express';
import { SettingsModel } from '../models/repositories.js';
import type { AutomationSettingsDocument } from '../models/types.js';
import { socketHub } from '../sockets/socketHub.js';
import { logger } from '../utils/logger.js';

export const automationController = {
  async getSettings(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const settings = await SettingsModel.getAutomationSettings();
      res.json({ settings });
    } catch (err) {
      next(err);
    }
  },

  async updateSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const patch = req.body as Partial<AutomationSettingsDocument>;
      const updated = await SettingsModel.saveAutomationSettings(patch);
      await logger.info('automation', 'Automation settings updated', {
        enabled: updated.enabled,
        blockedContactsCount: updated.blockedContactIds.length
      });
      res.json({ settings: updated });
    } catch (err) {
      next(err);
    }
  },

  async enable(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const updated = await SettingsModel.saveAutomationSettings({
        enabled: true,
        emergencyStopped: false,
        emergencyStopReason: undefined
      });
      socketHub.emit('automation:enabled', updated);
      await logger.info('automation', 'Autonomous assistant enabled');
      res.json({ settings: updated });
    } catch (err) {
      next(err);
    }
  },

  async disable(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const updated = await SettingsModel.saveAutomationSettings({
        enabled: false
      });
      socketHub.emit('automation:disabled', updated);
      await logger.info('automation', 'Autonomous assistant disabled');
      res.json({ settings: updated });
    } catch (err) {
      next(err);
    }
  },

  async emergencyStop(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { reason } = req.body as { reason?: string };
      const updated = await SettingsModel.saveAutomationSettings({
        enabled: false,
        emergencyStopped: true,
        emergencyStoppedAt: new Date().toISOString(),
        emergencyStopReason: reason || 'Manual emergency stop triggered from dashboard'
      });
      socketHub.emit('automation:disabled', {
        ...updated,
        emergencyStopTriggered: true
      });
      await logger.security('automation', 'EMERGENCY STOP triggered', {
        reason: updated.emergencyStopReason,
        userId: req.user?.userId
      });
      res.json({ settings: updated });
    } catch (err) {
      next(err);
    }
  }
};
