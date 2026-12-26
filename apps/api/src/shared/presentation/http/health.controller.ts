import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DEFAULT_APP_VERSION } from '../../../bootstrap/constants';
import { Public } from '../decorators/public.decorator';

@ApiTags('Platform')
@Controller()
export class HealthController {
  constructor(private readonly config: ConfigService) {}

  @Public()
  @Get('health')
  @ApiOperation({ summary: 'فحص جاهزية المنصة' })
  @ApiOkResponse({
    schema: {
      example: {
        success: true,
        data: { status: 'ok', version: '0.1.0', time: '2026-12-24T00:00:00.000Z' },
      },
    },
  })
  health(): { status: 'ok'; version: string; time: string } {
    return {
      status: 'ok',
      version: this.config.get<string>('APP_VERSION') ?? DEFAULT_APP_VERSION,
      time: new Date().toISOString(),
    };
  }
}
