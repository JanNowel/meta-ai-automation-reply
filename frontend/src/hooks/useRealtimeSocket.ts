import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { RealtimeEventItem } from '@/types';

const WATCHED_EVENTS = [
  'conversation:new',
  'message:received',
  'message:generated',
  'message:sent',
  'message:failed',
  'ai:model_changed',
  'ai:provider_status',
  'automation:enabled',
  'automation:disabled',
  'messaging:connection_status'
] as const;

export function useRealtimeSocket(
  token: string | null,
  onEvent?: (event: string, payload: unknown) => void
) {
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<RealtimeEventItem[]>([]);

  useEffect(() => {
    if (!token) {
      setConnected(false);
      return;
    }

    const socketUrl = (import.meta.env.VITE_SOCKET_URL as string | undefined) || window.location.origin;
    const socket: Socket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling']
    });

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    for (const eventName of WATCHED_EVENTS) {
      socket.on(eventName, (payload: unknown) => {
        const entry: RealtimeEventItem = {
          id: `${eventName}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          event: eventName,
          timestamp: new Date().toISOString(),
          payload
        };
        setEvents((prev) => [entry, ...prev].slice(0, 50));
        onEvent?.(eventName, payload);
      });
    }

    return () => {
      socket.disconnect();
    };
  }, [token, onEvent]);

  return { connected, events };
}
