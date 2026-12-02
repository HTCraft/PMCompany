import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
  const url = process.env.REDIS_URL;
  const host = this.config.get<string>('redis.host') ?? 'localhost';
  const port = this.config.get<number>('redis.port') ?? 6379;

  const options = {
    lazyConnect: false,
    maxRetriesPerRequest: 3,
  };

  // На хостинге используем REDIS_URL, локально — REDIS_HOST/REDIS_PORT
  this.client = url
    ? new Redis(url, options)
    : new Redis({ host, port, ...options });

  this.client.on('connect', () => {
    this.logger.log(`Redis подключён: ${url ? 'через REDIS_URL' : `${host}:${port}`}`);
  });

  this.client.on('error', (err) => {
    this.logger.error(`Redis ошибка: ${err.message}`);
  });
}

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit();
    }
  }

  /**
   * Получить Redis-клиент для прямых операций.
   */
  getClient(): Redis {
    return this.client;
  }

  // ============================================================
  // Онлайн-статус чата
  // ============================================================

  private onlineKey(userId: string): string {
    return `chat:online:${userId}`;
  }

  /**
   * Помечает пользователя онлайн.
   * TTL 60 секунд — продлевается через heartbeat.
   */
  async setOnline(userId: string, socketId: string): Promise<void> {
    await this.client.set(
      this.onlineKey(userId),
      socketId,
      'EX',
      60,
    );
    await this.client.sadd('chat:online:users', userId);
  }

  /**
   * Помечает пользователя офлайн.
   * Удаляет только если socketId совпадает — это защита от race condition,
   * когда у пользователя было несколько вкладок.
   */
  async setOffline(userId: string, socketId: string): Promise<void> {
    const currentSocket = await this.client.get(this.onlineKey(userId));
    if (currentSocket === socketId) {
      await this.client.del(this.onlineKey(userId));
      await this.client.srem('chat:online:users', userId);
    }
  }

  /**
   * Продлевает TTL онлайн-статуса.
   */
  async refreshOnline(userId: string, socketId: string): Promise<void> {
    const currentSocket = await this.client.get(this.onlineKey(userId));
    if (currentSocket === socketId) {
      await this.client.expire(this.onlineKey(userId), 60);
    }
  }

  /**
   * Проверяет, онлайн ли пользователь.
   */
  async isOnline(userId: string): Promise<boolean> {
    const exists = await this.client.exists(this.onlineKey(userId));
    return exists === 1;
  }

  /**
   * Возвращает список ID онлайн-пользователей.
   */
  async getOnlineUsers(): Promise<string[]> {
    // Удаляем «протухшие» записи из множества (TTL истёк, но из set не удалились)
    const userIds = await this.client.smembers('chat:online:users');
    const online: string[] = [];

    for (const userId of userIds) {
      const exists = await this.client.exists(this.onlineKey(userId));
      if (exists === 1) {
        online.push(userId);
      } else {
        await this.client.srem('chat:online:users', userId);
      }
    }

    return online;
  }

  /**
   * Возвращает список онлайн-пользователей среди указанных ID.
   * Используется для отображения статуса участников комнаты.
   */
  async filterOnline(userIds: string[]): Promise<string[]> {
    if (!userIds.length) return [];
    const pipeline = this.client.pipeline();
    userIds.forEach((id) => pipeline.exists(this.onlineKey(id)));
    const results = await pipeline.exec();
    if (!results) return [];

    return userIds.filter((_, idx) => results[idx]?.[1] === 1);
  }

  async ping(): Promise<string> {
    return this.client.ping();
  }
}
