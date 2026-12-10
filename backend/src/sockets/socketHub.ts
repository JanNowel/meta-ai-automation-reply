import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { config } from '../config/env.js';
import { verifyToken } from '../middleware/auth.middleware.js';
import { logger } from '../utils/logger.js';

export type SocketEventName =
  | 'conversation:new'
  | 'message:received'
  | 'message:generated'
  | 'message:sent'
  | 'message:failed'
  | 'ai:model_changed'
  | 'ai:provider_status'
  | 'automation:enabled'
  | 'automation:disabled'
  | 'messaging:connection_status';

class SocketHub {
  private io: SocketIOServer | null = null;

  public attach(httpServer: HttpServer): SocketIOServer {
    this.io = new SocketIOServer(httpServer, {
      cors: {
        origin: config.frontendUrl,
        credentials: true
      }
    });

    this.io.use((socket, next) => {
      const tokenFromAuth = typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : '';
      const authHeader = socket.handshake.headers.authorization;
      const tokenFromHeader =
        typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
          ? authHeader.slice('Bearer '.length).trim()
          : '';
      const token = tokenFromAuth || tokenFromHeader;

      if (!token) {
        void logger.security('socket', 'Rejected unauthenticated Socket.IO connection attempt', {
          socketId: socket.id
        });
        next(new Error('Authentication required'));
        return;
      }

      try {
        const user = verifyToken(token);
        socket.data.user = user;
        next();
      } catch {
        void logger.security('socket', 'Rejected Socket.IO connection with invalid token', {
          socketId: socket.id
        });
        next(new Error('Invalid authentication token'));
      }
    });

    this.io.on('connection', (socket) => {
      void logger.info('socket', 'Authenticated dashboard client connected', {
        socketId: socket.id,
        userId: socket.data.user?.userId
      });

      socket.on('disconnect', (reason) => {
        void logger.info('socket', 'Dashboard client disconnected', {
          socketId: socket.id,
          reason
        });
      });
    });

    return this.io;
  }

  public emit(event: SocketEventName, payload: unknown): void {
    if (!this.io) return;
    this.io.emit(event, payload);
  }

  public async close(): Promise<void> {
    if (!this.io) return;
    await new Promise<void>((resolve) => {
      this.io?.close(() => resolve());
    });
    this.io = null;
  }
}

export const socketHub = new SocketHub();
