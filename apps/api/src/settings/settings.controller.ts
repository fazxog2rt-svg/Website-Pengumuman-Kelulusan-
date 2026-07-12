import { Body, Controller, Get, Put, UseGuards, UsePipes } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { CurrentUser, RequirePermissions } from '../common/decorators';

// Settings are stored as key/value JSON rows so new keys don't require migrations.
const updateSchema = z
  .object({ key: z.string().min(1).max(80), value: z.any() })
  .strict();

@Controller('settings')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SettingsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequirePermissions('settings.read')
  async all() {
    const rows = await this.prisma.setting.findMany();
    return rows.reduce((acc, r) => ({ ...acc, [r.key]: r.value }), {} as Record<string, unknown>);
  }

  @Put()
  @RequirePermissions('settings.update')
  @UsePipes(new ZodValidationPipe(updateSchema))
  async update(@Body() dto: z.infer<typeof updateSchema>, @CurrentUser('id') userId: string) {
    const row = await this.prisma.setting.upsert({
      where: { key: dto.key },
      update: { value: dto.value },
      create: { key: dto.key, value: dto.value },
    });
    await this.audit.log({ userId, action: 'settings.update', entity: 'Setting', entityId: dto.key });
    return row;
  }
}
