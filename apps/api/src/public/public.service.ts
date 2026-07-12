import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { join } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { StudentLoginDto } from './public.schema';

@Injectable()
export class PublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Authenticates a student by NISN + login token and returns their result.
   * The token is the shared secret; both must match the same record, which
   * prevents enumerating results by NISN alone.
   */
  async login(dto: StudentLoginDto, ip?: string) {
    const student = await this.prisma.student.findUnique({
      where: { nisn: dto.nisn },
      include: { class: true, major: true, graduation: true },
    });

    if (!student || student.loginToken !== dto.token) {
      await this.audit.log({ action: 'student.login_failed', metadata: { nisn: dto.nisn }, ipAddress: ip });
      throw new UnauthorizedException('NISN atau token salah');
    }

    const announcementPublished = await this.isAnnouncementOpen();
    await this.audit.log({
      action: 'student.login',
      entity: 'Student',
      entityId: student.id,
      ipAddress: ip,
    });

    const g = student.graduation;
    const graduationPublic =
      announcementPublished && g
        ? {
            status: g.status,
            finalScore: g.finalScore?.toString() ?? null,
            skNumber: g.skNumber,
            verificationId: g.verificationId,
            signature: g.qrPayload,
            graduatedAt: g.graduatedAt,
            certificateUrl: g.certificateUrl,
          }
        : { status: 'PENDING', locked: !announcementPublished };

    return {
      student: {
        fullName: student.fullName,
        nisn: student.nisn,
        className: student.class.name,
        majorName: student.major.name,
        gender: student.gender,
      },
      graduation: graduationPublic,
      school: {
        name: this.config.get('school.name'),
        principalName: this.config.get('school.principalName'),
      },
      announcementOpen: announcementPublished,
    };
  }

  /** Announcement is open once the configured date+time has passed. */
  private async isAnnouncementOpen(): Promise<boolean> {
    const setting = await this.prisma.setting.findUnique({ where: { key: 'announcement.datetime' } });
    let target: Date;
    if (setting?.value) {
      target = new Date(String(setting.value));
    } else {
      const date = this.config.get<string>('school.announcementDate');
      const time = this.config.get<string>('school.announcementTime');
      target = new Date(`${date}T${time}:00`);
    }
    return Date.now() >= target.getTime();
  }

  async verify(verificationId: string, signature: string) {
    const graduation = await this.prisma.graduation.findUnique({
      where: { verificationId },
      include: { student: { include: { class: true, major: true } } },
    });
    if (!graduation || graduation.status !== 'LULUS' || graduation.qrPayload !== signature) {
      throw new NotFoundException('Sertifikat tidak ditemukan atau tidak valid');
    }
    return {
      valid: true,
      fullName: graduation.student.fullName,
      nisn: graduation.student.nisn,
      className: graduation.student.class.name,
      majorName: graduation.student.major.name,
      skNumber: graduation.skNumber,
      graduatedAt: graduation.graduatedAt,
      schoolName: this.config.get('school.name'),
    };
  }

  /** Resolves the absolute certificate PDF path for a verified graduate. */
  async certificatePathFor(nisn: string, token: string): Promise<string> {
    const student = await this.prisma.student.findUnique({
      where: { nisn },
      include: { graduation: true },
    });
    if (!student || student.loginToken !== token) throw new UnauthorizedException('Tidak sah');
    if (!student.graduation || student.graduation.status !== 'LULUS') {
      throw new NotFoundException('Belum ada surat kelulusan');
    }
    // certificateUrl is stored as /files/certificates/<file>; map to disk.
    const filename = `SK-${student.nisn}.pdf`;
    return join(process.cwd(), 'storage', 'certificates', filename);
  }
}
