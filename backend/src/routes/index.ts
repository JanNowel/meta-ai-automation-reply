import { Router } from 'express';
import { getDatabase } from '../config/firebase.js';
import { messagingRegistry } from '../adapters/messaging.registry.js';
import aiRoutes from './ai.routes.js';
import authRoutes from './auth.routes.js';
import automationRoutes from './automation.routes.js';
import conversationsRoutes from './conversations.routes.js';
import logsRoutes from './logs.routes.js';
import messagingRoutes from './messaging.routes.js';

const router = Router();

router.get('/health', async (_req, res) => {
  const dbHealth = await getDatabase().healthCheck();
  const messagingStatus = messagingRegistry.getActiveAdapter().getStatus();
  const statusCode = dbHealth.connected ? 200 : 503;

  res.status(statusCode).json({
    ok: dbHealth.connected,
    service: 'messenger-ai-assistant-backend',
    database: {
      engine: 'firebase-firestore',
      ...dbHealth
    },
    messaging: {
      provider: messagingStatus.provider,
      connected: messagingStatus.connected,
      isOfficialPersonalMessenger: messagingStatus.isOfficialPersonalMessenger,
      isMock: messagingStatus.isMock,
      canAutoSend: messagingStatus.canAutoSend
    },
    timestamp: new Date().toISOString()
  });
});

router.use('/auth', authRoutes);
router.use('/ai', aiRoutes);
router.use('/messaging', messagingRoutes);
router.use('/conversations', conversationsRoutes);
router.use('/automation', automationRoutes);
router.use('/logs', logsRoutes);

export default router;
