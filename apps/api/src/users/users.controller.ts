import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, UseGuards, UsePipes } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { CryptoService } from '../common/crypto/crypto.service';
import { AuditService } from '../audit/audit.service';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { CurrentUser, RequireRoles } from '../common/decorators';

const createUserSchema = z
  .object({
    email: z.string().email(),
    username: z.string().min(3).max(40),
    fullName: z.string().min(2).max(120),
    password: z.string().min(8).max(200),
    roleId: z.string().uuid(),
  })
  .strict();

const updateUserSchema = z
  .object({
    fullName: z.string().min(2).max(120).optional(),
    roleId: z.string().uuid().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireRoles('SUPER_ADMIN', 'ADMIN') // only admins manage admin users
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list() {
    return this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        username: true,
        fullName: true,
        isActive: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
        role: { select: { id: true, name: true } },
      },
    });
  }

  @Get('roles')
  roles() {
    return this.prisma.role.findMany({
      include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } },
    });
  }

  @Get('permissions')
  permissions() {
    return this.prisma.permission.findMany({ orderBy: { key: 'asc' } });
  }

  @Post()
  @RequireRoles('SUPER_ADMIN')
  @UsePipes(new ZodValidationPipe(createUserSchema))
  async create(@Body() dto: z.infer<typeof createUserSchema>, @CurrentUser('id') actorId: string) {
    const passwordHash = await this.crypto.hashPassword(dto.password);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        username: dto.username,
        fullName: dto.fullName,
        passwordHash,
        roleId: dto.roleId,
        admin: { create: {} },
      },
      select: { id: true, email: true, username: true, fullName: true },
    });
    await this.audit.log({ userId: actorId, action: 'user.create', entity: 'User', entityId: user.id });
    return user;
  }

  @Put(':id')
  @RequireRoles('SUPER_ADMIN')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateUserSchema)) dto: z.infer<typeof updateUserSchema>,
    @CurrentUser('id') actorId: string,
  ) {
    const user = await this.prisma.user.update({
      where: { id },
      data: dto,
      select: { id: true, fullName: true, isActive: true, role: { select: { name: true } } },
    });
    await this.audit.log({ userId: actorId, action: 'user.update', entity: 'User', entityId: id });
    return user;
  }

  @Delete(':id')
  @RequireRoles('SUPER_ADMIN')
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    if (id === actorId) return { error: 'Cannot delete yourself' };
    // Revoke sessions then deactivate (soft) to preserve audit references.
    await this.prisma.session.updateMany({ where: { userId: id }, data: { isRevoked: true } });
    await this.prisma.user.update({ where: { id }, data: { isActive: false } });
    await this.audit.log({ userId: actorId, action: 'user.deactivate', entity: 'User', entityId: id });
    return { success: true };
  }
}
