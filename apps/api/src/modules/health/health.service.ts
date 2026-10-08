import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';

export interface HealthItem {
  status: 'up' | 'down';
  latencyMs: number;
  error?: string;
}

export interface HealthCheckResult {
  status: 'ok' | 'degraded' | 'error';
  timestamp: string;
  uptime: number;
  version: string;
  checks: {
    database: HealthItem;
    redis: HealthItem;
  };
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async check(): Promise<HealthCheckResult> {
    const [database, redis] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
    ]);

    const allUp = database.status === 'up' && redis.status === 'up';
    const allDown = database.status === 'down' && redis.status === 'down';

    const status: HealthCheckResult['status'] = allUp
      ? 'ok'
      : allDown
        ? 'error'
        : 'degraded';

    return {
      status,
      timestamp: new Date().toISOString(),
      uptime: Math.floor(process.uptime()),
      version: process.env.npm_package_version ?? '0.0.0',
      checks: { database, redis },
    };
  }

  private async checkDatabase(): Promise<HealthItem> {
    const start = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'up', latencyMs: Date.now() - start };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      this.logger.error(`Database health check failed: ${error}`);
      return { status: 'down', latencyMs: Date.now() - start, error };
    }
  }

  private async checkRedis(): Promise<HealthItem> {
    const start = Date.now();
    try {
      const reply = await this.redis.ping();
      if (reply !== 'PONG') {
        throw new Error(`Unexpected Redis reply: ${reply}`);
      }
      return { status: 'up', latencyMs: Date.now() - start };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      this.logger.error(`Redis health check failed: ${error}`);
      return { status: 'down', latencyMs: Date.now() - start, error };
    }
  }
}
