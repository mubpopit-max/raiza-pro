import { Controller, Get, Module } from '@nestjs/common';

@Controller('health')
class HealthController {
  @Get()
  check() {
    return { status: 'ok', service: 'raiza-pro-api' };
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
