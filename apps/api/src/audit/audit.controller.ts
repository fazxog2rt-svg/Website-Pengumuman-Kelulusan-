import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators';

@Controller('logs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  private paginate(page?: string, pageSize?: string) {
    const p = Math.max(1, parseInt(page ?? '1', 10));
    const size = Math.min(100, Math.max(1, parseInt(pageSize ?? '20', 10)));
    return { skip: (p - 1) * size, take: size, page: p, size };
  }

  @Get('audit')
  @RequirePermissions('logs.read')
  async audit(@Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const { skip, take, page: p, size } = this.paginate(page, pageSize);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { username: true, fullName: true } } },
      }),
      this.prisma.auditLog.count(),
    ]);
    return { items, total, page: p, pageSize: size };
  }

  @Get('login-history')
  @RequirePermissions('logs.read')
  async loginHistory(@Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const { skip, take, page: p, size } = this.paginate(page, pageSize);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.loginHistory.findMany({ skip, take, orderBy: { createdAt: 'desc' } }),
      this.prisma.loginHistory.count(),
    ]);
    return { items, total, page: p, pageSize: size };
  }

  @Get('activity')
  @RequirePermissions('logs.read')
  async activity(@Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const { skip, take, page: p, size } = this.paginate(page, pageSize);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.activityLog.findMany({ skip, take, orderBy: { createdAt: 'desc' } }),
      this.prisma.activityLog.count(),
    ]);
    return { items, total, page: p, pageSize: size };
  }

  @Get('security')
  @RequirePermissions('logs.read')
  async security(@Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    const { skip, take, page: p, size } = this.paginate(page, pageSize);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.failedLogin.findMany({ skip, take, orderBy: { createdAt: 'desc' } }),
      this.prisma.failedLogin.count(),
    ]);
    return { items, total, page: p, pageSize: size };
  }
}
