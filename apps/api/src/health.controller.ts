import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from './common/decorators/public.decorator';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Public()
  @Get()
  @ApiOperation({ summary: 'Cek status layanan API' })
  check() {
    return {
      status: 'ok',
      service: 'fintrack-api',
      timestamp: new Date().toISOString(),
    };
  }
}
