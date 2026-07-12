import { Body, Controller, Get, Post, UseGuards, UsePipes } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators';

const majorSchema = z.object({ code: z.string().min(1).max(20), name: z.string().min(1).max(100) }).strict();
const classSchema = z
  .object({ name: z.string().min(1).max(60), grade: z.coerce.number().int().min(1).max(13).default(12), majorId: z.string().uuid() })
  .strict();

@Controller('academic')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AcademicController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('majors')
  @RequirePermissions('students.read')
  majors() {
    return this.prisma.major.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { students: true } } } });
  }

  @Get('classes')
  @RequirePermissions('students.read')
  classes() {
    return this.prisma.class.findMany({
      orderBy: { name: 'asc' },
      include: { major: true, _count: { select: { students: true } } },
    });
  }

  @Post('majors')
  @RequirePermissions('students.create')
  @UsePipes(new ZodValidationPipe(majorSchema))
  createMajor(@Body() dto: z.infer<typeof majorSchema>) {
    return this.prisma.major.create({ data: dto });
  }

  @Post('classes')
  @RequirePermissions('students.create')
  @UsePipes(new ZodValidationPipe(classSchema))
  createClass(@Body() dto: z.infer<typeof classSchema>) {
    return this.prisma.class.create({ data: dto });
  }
}
