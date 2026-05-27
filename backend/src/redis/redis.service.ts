import { BadRequestException, Injectable, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import Redis from 'ioredis';

type RedisConnectionPayload = {
  host: string;
  port: number;
  password?: string;
  db?: number;
};

@Injectable()
export class RedisService implements OnModuleDestroy {
  private client: Redis | null = null;
  private config: RedisConnectionPayload | null = null;

  async connect(payload: RedisConnectionPayload) {
    if (!payload.host || !payload.port) {
      throw new BadRequestException(this.buildResponse(false, null, 'Redis 连接参数不完整'));
    }

    await this.closeClient();
    const client = new Redis({
      host: payload.host,
      port: Number(payload.port),
      password: payload.password || undefined,
      db: Number(payload.db) || 0,
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 5000,
    });
    client.on('error', () => undefined);

    try {
      await client.connect();
      await client.ping();
      this.client = client;
      this.config = {
        host: payload.host,
        port: Number(payload.port),
        password: payload.password || '',
        db: Number(payload.db) || 0,
      };
      return this.buildResponse(true, {
        connected: true,
        host: this.config.host,
        port: this.config.port,
        db: this.config.db,
      }, 'Redis 连接成功');
    } catch (error) {
      client.disconnect();
      throw new BadRequestException(this.buildResponse(false, null, this.getErrorMessage(error, 'Redis 连接失败')));
    }
  }

  async disconnect() {
    await this.closeClient();
    this.config = null;
    return this.buildResponse(true, { connected: false }, 'Redis 已断开');
  }

  getStatus() {
    return this.buildResponse(true, {
      connected: Boolean(this.client && this.config && this.client.status === 'ready'),
      config: this.config
        ? {
            host: this.config.host,
            port: this.config.port,
            db: this.config.db,
          }
        : null,
    });
  }

  async ping() {
    const client = this.ensureClient();
    const pong = await client.ping();
    return this.buildResponse(true, { result: pong });
  }

  async set(key: string, value: string, ttl?: number) {
    if (!key) {
      throw new BadRequestException(this.buildResponse(false, null, 'Key 不能为空'));
    }
    const client = this.ensureClient();
    const result = ttl ? await client.set(key, value, 'EX', Number(ttl)) : await client.set(key, value);
    return this.buildResponse(true, { key, result }, 'SET 成功', ttl ? `SET ${key} ${value} EX ${Number(ttl)}`
      : `SET ${key} ${value}`);
  }

  async get(key: string) {
    if (!key) {
      throw new BadRequestException(this.buildResponse(false, null, 'Key 不能为空'));
    }
    const client = this.ensureClient();
    const value = await client.get(key);
    return this.buildResponse(true, { key, value }, value === null ? 'Key 不存在' : 'GET 成功', `GET ${key}`);
  }

  async ttl(key: string) {
    if (!key) {
      throw new BadRequestException(this.buildResponse(false, null, 'Key 不能为空'));
    }
    const client = this.ensureClient();
    const value = await client.ttl(key);
    return this.buildResponse(true, { key, ttl: value }, 'TTL 查询成功', `TTL ${key}`);
  }

  async incr(key: string) {
    if (!key) {
      throw new BadRequestException(this.buildResponse(false, null, 'Key 不能为空'));
    }
    const client = this.ensureClient();
    const value = await client.incr(key);
    return this.buildResponse(true, { key, value }, 'INCR 成功', `INCR ${key}`);
  }

  async onModuleDestroy() {
    await this.closeClient();
  }

  private ensureClient() {
    if (!this.client || this.client.status !== 'ready') {
      throw new ServiceUnavailableException(this.buildResponse(false, null, '请先连接 Redis'));
    }
    return this.client;
  }

  private async closeClient() {
    if (this.client) {
      this.client.disconnect();
      this.client = null;
    }
  }

  private buildResponse(success: boolean, data: unknown, message = 'ok', sqlPreview?: string) {
    return {
      success,
      data,
      message,
      ...(sqlPreview ? { sqlPreview } : {}),
    };
  }

  private getErrorMessage(error: unknown, fallback: string) {
    if (error instanceof Error && error.message) {
      return error.message;
    }
    if (typeof error === 'string') {
      return error;
    }
    return fallback;
  }
}
