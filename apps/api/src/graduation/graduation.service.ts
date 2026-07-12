import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GraduationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CryptoService } from '../common/crypto/crypto.service';
import { AuditService } from '../audit/audit.service';
import { CertificateService } from './certificate.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { SetStatusDto } from './graduation.schema';

@Injectable()
export class GraduationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    private readonly certificates: CertificateService,
    private readonly whatsapp: WhatsappService,
    private readonly config: ConfigService,
  ) {}

  private async nextSkNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.prisma.graduation.count({
      where: { skNumber: { not: null }, graduatedAt: { gte: new Date(`${year}-01-01`) } },
    });
    const seq = String(count + 1).padStart(4, '0');
    return `421/SK-LULUS/${year}/${seq}`;
  }

  /**
   * Core business rule: setting a student to LULUS triggers the full pipeline
   * (SK number, verification id, QR, certificate PDF, WhatsApp queue, audit).
   * All DB writes happen in a single transaction; side effects (PDF, WA) run
   * after the transaction commits.
   */
  async setStatus(studentId: string, dto: SetStatusDto, actorId: string, ip?: string) {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      include: { graduation: true, class: true, major: true },
    });
    if (!student) throw new NotFoundException('Student not found');

    if (dto.status !== 'LULUS') {
      const graduation = await this.prisma.graduation.update({
        where: { studentId },
        data: {
          status: dto.status as GraduationStatus,
          finalScore: dto.finalScore ?? null,
          // Clear certification artifacts when not graduating.
          skNumber: null,
          verificationId: null,
          qrPayload: null,
          certificateUrl: null,
          graduatedAt: null,
        },
      });
      await this.audit.log({
        userId: actorId,
        action: 'graduation.set_status',
        entity: 'Graduation',
        entityId: graduation.id,
        metadata: { status: dto.status },
        ipAddress: ip,
      });
      return graduation;
    }

    // --- LULUS pipeline ---
    const skNumber = await this.nextSkNumber();
    const verificationId = this.crypto.randomHex(12);
    const signature = this.crypto.sign(verificationId);
    const graduatedAt = new Date();

    const graduation = await this.prisma.$transaction(async (tx) => {
      return tx.graduation.update({
        where: { studentId },
        data: {
          status: 'LULUS',
          finalScore: dto.finalScore ?? student.graduation?.finalScore ?? null,
          skNumber,
          verificationId,
          qrPayload: signature,
          graduatedAt,
          publishedAt: graduatedAt,
        },
      });
    });

    // Side effects after commit.
    const qrDataUrl = await this.certificates.qrDataUrl(verificationId, signature);
    const certificateUrl = await this.certificates.generatePdf({
      fullName: student.fullName,
      nisn: student.nisn,
      className: student.class.name,
      majorName: student.major.name,
      finalScore: (dto.finalScore ?? student.graduation?.finalScore)?.toString(),
      skNumber,
      verificationId,
      graduatedAt,
      qrDataUrl,
    });
    await this.prisma.graduation.update({ where: { studentId }, data: { certificateUrl } });

    // Queue WhatsApp notification if the student has a number.
    if (student.whatsapp) {
      const link = `${this.config.get('publicAppUrl')}/verify/${verificationId}?sig=${signature}`;
      const message =
        `Selamat ${student.fullName}! 🎓\n\n` +
        `Anda dinyatakan *LULUS* dari ${this.config.get('school.name')}.\n` +
        `Nomor SK: ${skNumber}\n` +
        `Verifikasi & unduh SK: ${link}\n\n` +
        `Terima kasih.`;
      await this.whatsapp.enqueue(student.whatsapp, message, student.id);
    }

    await this.audit.log({
      userId: actorId,
      action: 'graduation.graduate',
      entity: 'Graduation',
      entityId: graduation.id,
      metadata: { skNumber, verificationId },
      ipAddress: ip,
    });

    return { ...graduation, certificateUrl };
  }

  async bulkSetStatus(studentIds: string[], status: SetStatusDto['status'], actorId: string, ip?: string) {
    let processed = 0;
    for (const id of studentIds) {
      await this.setStatus(id, { status }, actorId, ip);
      processed++;
    }
    return { processed };
  }

  async stats() {
    const [total, lulus, tidakLulus, pending] = await this.prisma.$transaction([
      this.prisma.student.count(),
      this.prisma.graduation.count({ where: { status: 'LULUS' } }),
      this.prisma.graduation.count({ where: { status: 'TIDAK_LULUS' } }),
      this.prisma.graduation.count({ where: { status: 'PENDING' } }),
    ]);
    return { total, lulus, tidakLulus, pending };
  }

  /** Public verification for the QR link. Constant-time signature check. */
  async verify(verificationId: string, signature: string) {
    if (!this.crypto.verifySignature(verificationId, signature)) {
      throw new NotFoundException('Invalid verification');
    }
    const graduation = await this.prisma.graduation.findUnique({
      where: { verificationId },
      include: { student: { include: { class: true, major: true } } },
    });
    if (!graduation || graduation.status !== 'LULUS') {
      throw new NotFoundException('Certificate not found');
    }
    return {
      valid: true,
      fullName: graduation.student.fullName,
      nisn: graduation.student.nisn,
      className: graduation.student.class.name,
      majorName: graduation.student.major.name,
      skNumber: graduation.skNumber,
      graduatedAt: graduation.graduatedAt,
      status: graduation.status,
    };
  }
}
