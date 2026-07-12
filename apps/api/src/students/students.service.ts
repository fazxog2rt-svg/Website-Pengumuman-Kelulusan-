import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CryptoService } from '../common/crypto/crypto.service';
import { AuditService } from '../audit/audit.service';
import {
  BulkUpdateDto,
  CreateStudentDto,
  QueryStudentsDto,
  UpdateStudentDto,
} from './students.schema';

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
  ) {}

  /** Generates a unique login token, retrying on the (rare) collision. */
  async generateUniqueToken(): Promise<string> {
    for (let i = 0; i < 10; i++) {
      const token = this.crypto.randomToken(16);
      const exists = await this.prisma.student.findUnique({ where: { loginToken: token } });
      if (!exists) return token;
    }
    throw new Error('Unable to generate a unique token');
  }

  async findMany(query: QueryStudentsDto) {
    const where: Prisma.StudentWhereInput = {};
    if (query.q) {
      where.OR = [
        { fullName: { contains: query.q, mode: 'insensitive' } },
        { nisn: { contains: query.q } },
        { nis: { contains: query.q } },
      ];
    }
    if (query.classId) where.classId = query.classId;
    if (query.majorId) where.majorId = query.majorId;
    if (query.status) where.graduation = { status: query.status };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.student.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { [query.sortBy]: query.sortDir },
        include: {
          class: true,
          major: true,
          graduation: { select: { status: true, finalScore: true, skNumber: true } },
        },
      }),
      this.prisma.student.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async findOne(id: string) {
    const student = await this.prisma.student.findUnique({
      where: { id },
      include: { class: true, major: true, graduation: true },
    });
    if (!student) throw new NotFoundException('Student not found');
    return student;
  }

  async create(dto: CreateStudentDto, actorId: string, ip?: string) {
    await this.assertRefsExist(dto.classId, dto.majorId);
    const loginToken = await this.generateUniqueToken();
    try {
      const student = await this.prisma.student.create({
        data: { ...dto, loginToken, graduation: { create: { status: 'PENDING' } } },
        include: { class: true, major: true, graduation: true },
      });
      await this.audit.log({
        userId: actorId,
        action: 'student.create',
        entity: 'Student',
        entityId: student.id,
        ipAddress: ip,
      });
      return student;
    } catch (err) {
      this.handleUnique(err);
    }
  }

  async update(id: string, dto: UpdateStudentDto, actorId: string, ip?: string) {
    await this.findOne(id);
    if (dto.classId || dto.majorId) {
      await this.assertRefsExist(dto.classId, dto.majorId);
    }
    try {
      const student = await this.prisma.student.update({
        where: { id },
        data: dto,
        include: { class: true, major: true, graduation: true },
      });
      await this.audit.log({
        userId: actorId,
        action: 'student.update',
        entity: 'Student',
        entityId: id,
        ipAddress: ip,
      });
      return student;
    } catch (err) {
      this.handleUnique(err);
    }
  }

  async remove(id: string, actorId: string, ip?: string) {
    await this.findOne(id);
    await this.prisma.student.delete({ where: { id } });
    await this.audit.log({
      userId: actorId,
      action: 'student.delete',
      entity: 'Student',
      entityId: id,
      ipAddress: ip,
    });
    return { success: true };
  }

  async bulkDelete(ids: string[], actorId: string, ip?: string) {
    const result = await this.prisma.student.deleteMany({ where: { id: { in: ids } } });
    await this.audit.log({
      userId: actorId,
      action: 'student.bulk_delete',
      entity: 'Student',
      metadata: { count: result.count, ids },
      ipAddress: ip,
    });
    return { deleted: result.count };
  }

  async bulkUpdate(dto: BulkUpdateDto, actorId: string, ip?: string) {
    if (Object.keys(dto.data).length === 0) throw new BadRequestException('No fields to update');
    await this.assertRefsExist(dto.data.classId, dto.data.majorId);
    const result = await this.prisma.student.updateMany({
      where: { id: { in: dto.ids } },
      data: dto.data,
    });
    await this.audit.log({
      userId: actorId,
      action: 'student.bulk_update',
      entity: 'Student',
      metadata: { count: result.count },
      ipAddress: ip,
    });
    return { updated: result.count };
  }

  async resetToken(id: string, actorId: string, ip?: string) {
    await this.findOne(id);
    const loginToken = await this.generateUniqueToken();
    const student = await this.prisma.student.update({ where: { id }, data: { loginToken } });
    await this.audit.log({
      userId: actorId,
      action: 'student.reset_token',
      entity: 'Student',
      entityId: id,
      ipAddress: ip,
    });
    return { id: student.id, loginToken };
  }

  /** For export flows — returns the full filtered set (no pagination). */
  async exportRows(query: Omit<QueryStudentsDto, 'page' | 'pageSize'>) {
    const where: Prisma.StudentWhereInput = {};
    if (query.q) where.OR = [{ fullName: { contains: query.q, mode: 'insensitive' } }, { nisn: { contains: query.q } }];
    if (query.classId) where.classId = query.classId;
    if (query.majorId) where.majorId = query.majorId;
    if (query.status) where.graduation = { status: query.status };
    return this.prisma.student.findMany({
      where,
      orderBy: { fullName: 'asc' },
      include: { class: true, major: true, graduation: true },
    });
  }

  // ---- helpers ------------------------------------------------------------
  private async assertRefsExist(classId?: string, majorId?: string) {
    if (classId) {
      const c = await this.prisma.class.findUnique({ where: { id: classId } });
      if (!c) throw new BadRequestException('Invalid classId');
    }
    if (majorId) {
      const m = await this.prisma.major.findUnique({ where: { id: majorId } });
      if (!m) throw new BadRequestException('Invalid majorId');
    }
  }

  private handleUnique(err: unknown): never {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const target = (err.meta?.target as string[])?.join(', ') ?? 'field';
      throw new ConflictException(`Duplicate value for ${target}`);
    }
    throw err as Error;
  }
}
