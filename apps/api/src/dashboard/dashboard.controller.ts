import { Controller, Get, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators';

@Controller('dashboard')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('overview')
  @RequirePermissions('dashboard.read')
  overview() {
    return this.dashboard.overview();
  }

  @Get('login-trend')
  @RequirePermissions('dashboard.read')
  loginTrend() {
    return this.dashboard.loginTrend();
  }

  @Get('by-major')
  @RequirePermissions('dashboard.read')
  byMajor() {
    return this.dashboard.byMajor();
  }
}
