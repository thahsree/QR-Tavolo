import { Controller, Get } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    let db = 'ok';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      db = 'degraded';
    }

    return {
      status: db === 'ok' ? 'ok' : 'degraded',
      service: '@tavolo/api',
      db,
      timestamp: new Date().toISOString(),
    };
  }
}
