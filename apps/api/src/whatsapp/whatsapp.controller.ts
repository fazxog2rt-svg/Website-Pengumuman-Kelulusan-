import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { WhatsappService } from './whatsapp.service';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators';

const testSchema = z
  .object({ toNumber: z.string().min(8).max(25), message: z.string().min(1).max(1000) })
  .strict();

@Controller('whatsapp')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class WhatsappController {
  constructor(private readonly whatsapp: WhatsappService) {}

  @Get('history')
  @RequirePermissions('whatsapp.read')
  history(@Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.whatsapp.history(
      Math.max(1, parseInt(page ?? '1', 10)),
      Math.min(100, parseInt(pageSize ?? '20', 10)),
    );
  }

  @Get('stats')
  @RequirePermissions('whatsapp.read')
  stats() {
    return this.whatsapp.queueStats();
  }

  @Post('test')
  @RequirePermissions('whatsapp.send')
  test(@Body(new ZodValidationPipe(testSchema)) dto: z.infer<typeof testSchema>) {
    return this.whatsapp.sendTest(dto.toNumber, dto.message);
  }

  @Post(':id/retry')
  @RequirePermissions('whatsapp.send')
  retry(@Param('id', ParseUUIDPipe) id: string) {
    return this.whatsapp.retry(id);
  }

  @Post('retry-failed')
  @RequirePermissions('whatsapp.send')
  retryFailed() {
    return this.whatsapp.retryAllFailed();
  }
}
