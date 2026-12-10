import http from 'node:http';
import bcrypt from 'bcryptjs';
import { createApp } from './app.js';
import { config } from './config/env.js';
import { getDatabase } from './config/firebase.js';
import { UserModel } from './models/repositories.js';
import { aiRouterService } from './services/aiRouter.service.js';
import { messagingRegistry } from './adapters/messaging.registry.js';
import { socketHub } from './sockets/socketHub.js';
import { generateId } from './utils/crypto.js';
import { logger } from './utils/logger.js';

async function bootstrapAdminUser(): Promise<void> {
  if (!config.adminEmail || !config.adminPassword) return;
  const db = getDatabase();
  if (!db.isConnected()) return;

  try {
    const existing = await UserModel.findByEmail(config.adminEmail);
    if (existing) return;

    const now = new Date().toISOString();
    const passwordHash = await bcrypt.hash(config.adminPassword, 10);
    await UserModel.create({
      id: generateId('usr'),
      email: config.adminEmail.toLowerCase().trim(),
      name: 'System Admin',
      role: 'admin',
      passwordHash,
      createdAt: now,
      updatedAt: now
    });
    await logger.info('bootstrap', 'Created initial admin account from environment variables');
  } catch (err) {
    await logger.warn('bootstrap', 'Could not bootstrap admin account', {
      error: err instanceof Error ? err.message : 'unknown'
    });
  }
}

async function start(): Promise<void> {
  const app = createApp();
  const server = http.createServer(app);
  socketHub.attach(server);

  aiRouterService.onProviderStatus((status) => {
    socketHub.emit('ai:provider_status', status);
  });

  messagingRegistry.onStatusChange((status) => {
    socketHub.emit('messaging:connection_status', status);
  });

  await bootstrapAdminUser();

  if (config.messaging.provider === 'facebook-page' && config.facebookPage.pageAccessToken) {
    await messagingRegistry.connectProvider('facebook-page');
  }

  server.listen(config.port, () => {
    void logger.info('server', `Backend listening on port ${config.port}`, {
      env: config.nodeEnv,
      databaseMode: getDatabase().mode,
      messagingProvider: messagingRegistry.getActiveAdapter().id
    });
  });

  const shutdown = async (signal: string) => {
    await logger.info('server', `Received ${signal}; shutting down gracefully`);
    await socketHub.close();
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void start();
