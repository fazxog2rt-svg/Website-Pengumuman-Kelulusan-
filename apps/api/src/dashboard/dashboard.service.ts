import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const fiveMinAgo = new Date(now.getTime() - 5 * 60 * 1000);

    const [
      totalStudents,
      lulus,
      tidakLulus,
      pending,
      loginsToday,
      activeSessions,
      recentVisitors,
    ] = await this.prisma.$transaction([
      this.prisma.student.count(),
      this.prisma.graduation.count({ where: { status: 'LULUS' } }),
      this.prisma.graduation.count({ where: { status: 'TIDAK_LULUS' } }),
      this.prisma.graduation.count({ where: { status: 'PENDING' } }),
      this.prisma.loginHistory.count({ where: { success: true, createdAt: { gte: startOfDay } } }),
      this.prisma.session.count({ where: { isRevoked: false, expiresAt: { gte: now } } }),
      // Distinct student logins in the last 5 minutes ~= realtime visitors.
      this.prisma.auditLog.count({
        where: { action: 'student.login', createdAt: { gte: fiveMinAgo } },
      }),
    ]);

    return {
      totalStudents,
      lulus,
      tidakLulus,
      pending,
      loginsToday,
      activeAdminSessions: activeSessions,
      realtimeVisitors: recentVisitors,
      graduationRate: totalStudents ? Math.round((lulus / totalStudents) * 100) : 0,
    };
  }

  /** Login counts per day for the last 14 days (chart data). */
  async loginTrend() {
    const days = 14;
    const since = new Date();
    since.setDate(since.getDate() - (days - 1));
    since.setHours(0, 0, 0, 0);

    const rows = await this.prisma.loginHistory.findMany({
      where: { createdAt: { gte: since } },
      select: { createdAt: true, success: true },
    });

    const buckets = new Map<string, { success: number; failed: number }>();
    for (let i = 0; i < days; i++) {
      const d = new Date(since);
      d.setDate(since.getDate() + i);
      buckets.set(d.toISOString().slice(0, 10), { success: 0, failed: 0 });
    }
    for (const r of rows) {
      const key = r.createdAt.toISOString().slice(0, 10);
      const bucket = buckets.get(key);
      if (bucket) r.success ? bucket.success++ : bucket.failed++;
    }
    return Array.from(buckets.entries()).map(([date, v]) => ({ date, ...v }));
  }

  /** Graduation breakdown per major (chart data). */
  async byMajor() {
    const majors = await this.prisma.major.findMany({
      include: {
        students: { include: { graduation: { select: { status: true } } } },
      },
    });
    return majors.map((m) => {
      const lulus = m.students.filter((s) => s.graduation?.status === 'LULUS').length;
      const tidakLulus = m.students.filter((s) => s.graduation?.status === 'TIDAK_LULUS').length;
      return { major: m.name, code: m.code, total: m.students.length, lulus, tidakLulus };
    });
  }
}
