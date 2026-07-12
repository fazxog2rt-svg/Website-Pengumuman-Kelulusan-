import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { WhatsAppStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsappProvider } from './providers/provider.interface';
import { CloudProvider } from './providers/cloud.provider';
import { BaileysProvider } from './providers/baileys.provider';

const BACKOFF_BASE_MS = 30_000; // 30s * 2^attempts

@Injectable()
export class WhatsappService implements OnModuleInit {
  private readonly logger = new Logger('WhatsApp');
  private provider!: WhatsappProvider;
  private enabled = false;
  private processing = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    this.enabled = this.config.get<boolean>('whatsapp.enabled') ?? false;
    const providerName = this.config.get<string>('whatsapp.provider');
    if (providerName === 'cloud') {
      this.provider = new CloudProvider(
        this.config.get('whatsapp.cloudToken')!,
        this.config.get('whatsapp.cloudPhoneId')!,
      );
    } else {
      this.provider = new BaileysProvider(this.config.get('whatsapp.sessionDir')!);
    }
    this.logger.log(`WhatsApp provider=${this.provider.name} enabled=${this.enabled}`);
  }

  /** Adds a message to the queue. Delivery is handled asynchronously by the worker. */
  async enqueue(toNumber: string, message: string, studentId?: string) {
    const item = await this.prisma.whatsAppQueue.create({
      data: { toNumber, message, studentId, status: 'QUEUED', nextRunAt: new Date() },
    });
    await this.prisma.whatsAppLog.create({
      data: { queueId: item.id, status: 'QUEUED', detail: 'Enqueued' },
    });
    return item;
  }

  async sendTest(toNumber: string, message: string) {
    if (!this.enabled) return { ok: false, error: 'WhatsApp disabled (set WHATSAPP_ENABLED=true)' };
    return this.provider.send(toNumber, message);
  }

  private async transition(id: string, status: WhatsAppStatus, detail?: string, providerId?: string) {
    await this.prisma.$transaction([
      this.prisma.whatsAppQueue.update({ where: { id }, data: { status } }),
      this.prisma.whatsAppLog.create({ data: { queueId: id, status, detail, providerId } }),
    ]);
  }

  /** Cron worker: processes due queue items with exponential backoff on failure. */
  @Cron(CronExpression.EVERY_30_SECONDS)
  async processQueue() {
    if (!this.enabled || this.processing) return;
    this.processing = true;
    try {
      const due = await this.prisma.whatsAppQueue.findMany({
        where: {
          status: { in: ['QUEUED', 'FAILED'] },
          nextRunAt: { lte: new Date() },
        },
        orderBy: { nextRunAt: 'asc' },
        take: 20,
      });

      for (const item of due) {
        if (item.attempts >= item.maxAttempts) continue;
        await this.transition(item.id, 'SENDING');
        const result = await this.provider.send(item.toNumber, item.message);
        const attempts = item.attempts + 1;

        if (result.ok) {
          await this.prisma.whatsAppQueue.update({
            where: { id: item.id },
            data: { status: 'SENT', attempts },
          });
          await this.prisma.whatsAppLog.create({
            data: { queueId: item.id, status: 'SENT', providerId: result.providerId, detail: 'Delivered to provider' },
          });
        } else {
          const exhausted = attempts >= item.maxAttempts;
          const nextRunAt = new Date(Date.now() + BACKOFF_BASE_MS * Math.pow(2, attempts));
          await this.prisma.whatsAppQueue.update({
            where: { id: item.id },
            data: { status: 'FAILED', attempts, lastError: result.error, nextRunAt },
          });
          await this.prisma.whatsAppLog.create({
            data: {
              queueId: item.id,
              status: 'FAILED',
              detail: exhausted ? `Giving up: ${result.error}` : `Retry ${attempts}: ${result.error}`,
            },
          });
        }
      }
    } catch (err) {
      this.logger.error(`Queue processing error: ${(err as Error).message}`);
    } finally {
      this.processing = false;
    }
  }

  async retry(id: string) {
    const item = await this.prisma.whatsAppQueue.findUnique({ where: { id } });
    if (!item) return { ok: false, error: 'Not found' };
    await this.prisma.whatsAppQueue.update({
      where: { id },
      data: { status: 'QUEUED', nextRunAt: new Date(), lastError: null },
    });
    return { ok: true };
  }

  async retryAllFailed() {
    const result = await this.prisma.whatsAppQueue.updateMany({
      where: { status: 'FAILED' },
      data: { status: 'QUEUED', nextRunAt: new Date() },
    });
    return { requeued: result.count };
  }

  async history(page = 1, pageSize = 20) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.whatsAppQueue.findMany({
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        include: { student: { select: { fullName: true, nisn: true } }, logs: { orderBy: { createdAt: 'desc' }, take: 1 } },
      }),
      this.prisma.whatsAppQueue.count(),
    ]);
    return { items, total, page, pageSize };
  }

  async queueStats() {
    const grouped = await this.prisma.whatsAppQueue.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    return grouped.reduce((acc, g) => ({ ...acc, [g.status]: g._count._all }), {} as Record<string, number>);
  }
}
