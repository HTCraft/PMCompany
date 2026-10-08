import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { HealthService, HealthCheckResult } from './health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @Public()
  @SkipThrottle()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Проверка работоспособности API, БД и Redis' })
  @ApiResponse({
    status: 200,
    description: 'Сервис работает (возможно, с деградацией)',
    schema: {
      example: {
        status: 'ok',
        timestamp: '2026-10-08T12:00:00.000Z',
        uptime: 3600,
        version: '0.1.0',
        checks: {
          database: { status: 'up', latencyMs: 3 },
          redis: { status: 'up', latencyMs: 1 },
        },
      },
    },
  })
  check(): Promise<HealthCheckResult> {
    return this.health.check();
  }
}
