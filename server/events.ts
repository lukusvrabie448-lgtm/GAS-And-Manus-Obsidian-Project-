import type { Response } from 'express';

export interface ServerEvent {
  type: 'status' | 'stream' | 'metadata' | 'lyrics' | 'release' | 'connected';
  message: string;
  trackId?: string;
  source?: string;
  timestamp: number;
  data?: Record<string, unknown>;
}

const clients = new Set<Response>();

export function registerSseClient(res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  clients.add(res);

  const welcome: ServerEvent = {
    type: 'connected',
    message: 'Obsidian live stream ready',
    timestamp: Date.now(),
  };
  res.write(`data: ${JSON.stringify(welcome)}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(heartbeat);
      clients.delete(res);
    }
  }, 25000);

  res.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(res);
  });
}

export function broadcastEvent(event: Omit<ServerEvent, 'timestamp'>): void {
  const payload = `data: ${JSON.stringify({ ...event, timestamp: Date.now() })}\n\n`;
  for (const client of clients) {
    try {
      client.write(payload);
    } catch {
      clients.delete(client);
    }
  }
}
