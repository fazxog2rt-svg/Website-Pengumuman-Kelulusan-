import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

interface AuditEntry {
  userId?: string | null;
  action: string;
  entity?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

/** Writes immutable audit + activity records. Never throws into caller flow. */
@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');

  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntry): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId: entry.userId ?? null,
          action: entry.action,
          entity: entry.entity,
          entityId: entry.entityId,
          metadata: (entry.metadata as any) ?? undefined,
          ipAddress: entry.ipAddress,
        },
      });
    } catch (err) {
      this.logger.error(`Failed to write audit log: ${(err as Error).message}`);
    }
  }

  async activity(userId: string | null, message: string, context?: Record<string, unknown>) {
    try {
      await this.prisma.activityLog.create({
        data: { userId, message, context: (context as any) ?? undefined },
      });
    } catch (err) {
      this.logger.error(`Failed to write activity log: ${(err as Error).message}`);
    }
  }
}
