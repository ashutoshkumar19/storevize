import { Injectable, OnModuleDestroy } from '@nestjs/common';
import net from 'node:net';

function encodeRespCommand(args: string[]): Buffer {
  const parts: string[] = [`*${args.length}\r\n`];
  for (const arg of args) {
    const bufLen = Buffer.byteLength(arg, 'utf8');
    parts.push(`$${bufLen}\r\n${arg}\r\n`);
  }
  return Buffer.from(parts.join(''), 'utf8');
}

function parseRespReply(buf: Buffer): { value: string | number | null; complete: boolean } {
  const str = buf.toString('utf8');
  if (!str.includes('\r\n')) return { value: null, complete: false };
  const prefix = str[0];
  const firstCrLf = str.indexOf('\r\n');
  const firstLine = str.slice(1, firstCrLf);

  if (prefix === '+' || prefix === '-') {
    if (prefix === '-') throw new Error(`Redis error: ${firstLine}`);
    return { value: firstLine, complete: true };
  }
  if (prefix === ':') {
    return { value: Number(firstLine), complete: true };
  }
  if (prefix === '$') {
    const len = Number(firstLine);
    if (len === -1) return { value: null, complete: true };
    const start = firstCrLf + 2;
    const end = start + len;
    if (buf.length < end + 2) return { value: null, complete: false };
    return { value: buf.subarray(start, end).toString('utf8'), complete: true };
  }
  return { value: firstLine, complete: true };
}

/**
 * Lightweight zero-dependency Redis RESP2 client with graceful in-memory fallback.
 * Used for distributed idempotency keys, revoked JWT JTIs, and rate-limit counters
 * when REDIS_URL is configured (e.g. Docker Compose production stack).
 */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly fallback = new Map<string, { value: string; expiresAt: number }>();
  private readonly redisUrl = (process.env.REDIS_URL || '').trim();
  private healthy = false;
  private lastHealthCheckAt = 0;

  isConfigured(): boolean {
    return Boolean(this.redisUrl);
  }

  private parseUrl(): { host: string; port: number; password?: string } | null {
    if (!this.redisUrl) return null;
    try {
      const u = new URL(this.redisUrl);
      return {
        host: u.hostname || '127.0.0.1',
        port: Number(u.port || 6379),
        password: u.password ? decodeURIComponent(u.password) : undefined,
      };
    } catch {
      return null;
    }
  }

  private sendCommand(args: string[]): Promise<string | number | null> {
    const cfg = this.parseUrl();
    if (!cfg) return Promise.reject(new Error('REDIS_URL not configured'));

    return new Promise((resolve, reject) => {
      const socket = net.connect({ host: cfg.host, port: cfg.port, timeout: 1500 });
      let buffer = Buffer.alloc(0);
      let authed = !cfg.password;
      let settled = false;

      const finish = (err: Error | null, val?: string | number | null) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        if (err) reject(err);
        else resolve(val ?? null);
      };

      socket.once('connect', () => {
        if (cfg.password) {
          socket.write(encodeRespCommand(['AUTH', cfg.password]));
        } else {
          socket.write(encodeRespCommand(args));
        }
      });

      socket.on('data', (chunk) => {
        const chunkBuf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
        buffer = Buffer.concat([buffer, chunkBuf]);
        try {
          const parsed = parseRespReply(buffer);
          if (!parsed.complete) return;
          if (!authed) {
            authed = true;
            buffer = Buffer.alloc(0);
            socket.write(encodeRespCommand(args));
            return;
          }
          finish(null, parsed.value);
        } catch (err) {
          finish(err instanceof Error ? err : new Error(String(err)));
        }
      });

      socket.once('error', (err) => finish(err));
      socket.once('timeout', () => finish(new Error('Redis command timeout')));
    });
  }

  async ping(): Promise<boolean> {
    if (!this.isConfigured()) return false;
    const now = Date.now();
    if (now - this.lastHealthCheckAt < 5000) return this.healthy;
    this.lastHealthCheckAt = now;
    try {
      const res = await this.sendCommand(['PING']);
      this.healthy = res === 'PONG';
    } catch {
      this.healthy = false;
    }
    return this.healthy;
  }

  async get(key: string): Promise<string | null> {
    if (this.isConfigured()) {
      try {
        const res = await this.sendCommand(['GET', key]);
        return typeof res === 'string' ? res : null;
      } catch {
        // fall through to in-memory fallback
      }
    }
    const entry = this.fallback.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.fallback.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    if (this.isConfigured()) {
      try {
        await this.sendCommand(['SET', key, value, 'PX', String(Math.max(1000, Math.floor(ttlMs)))]);
        return;
      } catch {
        // fall through to in-memory fallback
      }
    }
    if (this.fallback.size >= 10_000) {
      const oldest = this.fallback.keys().next().value;
      if (oldest) this.fallback.delete(oldest);
    }
    this.fallback.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  async incrementWithWindow(key: string, windowMs: number): Promise<number | null> {
    if (!this.isConfigured()) return null;
    try {
      const count = await this.sendCommand(['INCR', key]);
      if (typeof count === 'number' && count === 1) {
        await this.sendCommand(['PEXPIRE', key, String(Math.max(1000, Math.floor(windowMs)))]);
      }
      return typeof count === 'number' ? count : null;
    } catch {
      return null;
    }
  }

  onModuleDestroy(): void {
    this.fallback.clear();
  }
}
