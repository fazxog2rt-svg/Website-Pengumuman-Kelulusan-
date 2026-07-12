import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { Request } from 'express';
import { GraduationService } from './graduation.service';
import {
  bulkSetStatusSchema,
  BulkSetStatusDto,
  setStatusSchema,
  SetStatusDto,
} from './graduation.schema';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { getRequestMeta } from '../common/request-context';

@Controller('graduation')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class GraduationController {
  constructor(private readonly graduation: GraduationService) {}

  @Get('stats')
  @RequirePermissions('graduation.read')
  stats() {
    return this.graduation.stats();
  }

  @Post('students/:id/status')
  @RequirePermissions('graduation.update')
  @UsePipes()
  setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(setStatusSchema)) dto: SetStatusDto,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
  ) {
    return this.graduation.setStatus(id, dto, userId, getRequestMeta(req).ipAddress);
  }

  @Post('bulk/status')
  @RequirePermissions('graduation.update')
  bulkSetStatus(
    @Body(new ZodValidationPipe(bulkSetStatusSchema)) dto: BulkSetStatusDto,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
  ) {
    return this.graduation.bulkSetStatus(dto.studentIds, dto.status, userId, getRequestMeta(req).ipAddress);
  }
}
