import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { authenticator } from 'otplib';
import { PrismaService } from '../prisma/prisma.service';
import { CryptoService } from '../common/crypto/crypto.service';
import { AuditService } from '../audit/audit.service';
import { RequestMeta } from '../common/request-context';
import { LoginDto } from './auth.schema';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessTtl: number;
  refreshTtl: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
  ) {}

  // ---- Brute-force protection --------------------------------------------
  private async assertNotLocked(identifier: string, ip: string) {
    const since = new Date(Date.now() - LOCK_WINDOW_MS);
    const recentFailures = await this.prisma.failedLogin.count({
      where: { identifier, createdAt: { gte: since } },
    });
    if (recentFailures >= MAX_FAILED_ATTEMPTS) {
      throw new ForbiddenException(
        'Too many failed attempts. Account temporarily locked. Try again later.',
      );
    }
  }

  private async recordFailure(
    identifier: string,
    userId: string | null,
    meta: RequestMeta,
    reason: string,
  ) {
    await this.prisma.failedLogin.create({
      data: { identifier, userId, ipAddress: meta.ipAddress, reason },
    });
    await this.prisma.loginHistory.create({
      data: {
        identifier,
        userId,
        success: false,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        deviceFingerprint: meta.deviceFingerprint,
      },
    });
  }

  // ---- Login --------------------------------------------------------------
  async login(dto: LoginDto, meta: RequestMeta): Promise<TokenPair & { user: any }> {
    await this.assertNotLocked(dto.identifier, meta.ipAddress);

    const user = await this.prisma.user.findFirst({
      where: { OR: [{ email: dto.identifier }, { username: dto.identifier }] },
      include: { role: true },
    });

    // Uniform failure handling to avoid user enumeration.
    if (!user || !user.isActive) {
      await this.recordFailure(dto.identifier, user?.id ?? null, meta, 'invalid_credentials');
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await this.crypto.verifyPassword(user.passwordHash, dto.password);
    if (!valid) {
      await this.recordFailure(dto.identifier, user.id, meta, 'invalid_password');
      throw new UnauthorizedException('Invalid credentials');
    }

    // Optional 2FA
    if (user.twoFactorEnabled && user.twoFactorSecret) {
      if (!dto.twoFactorCode) {
        throw new UnauthorizedException({ message: '2FA code required', twoFactorRequired: true });
      }
      const secret = this.crypto.decrypt(user.twoFactorSecret);
      if (!authenticator.verify({ token: dto.twoFactorCode, secret })) {
        await this.recordFailure(dto.identifier, user.id, meta, 'invalid_2fa');
        throw new UnauthorizedException('Invalid 2FA code');
      }
    }

    // Enforce single session: revoke prior sessions for this user.
    await this.prisma.session.updateMany({
      where: { userId: user.id, isRevoked: false },
      data: { isRevoked: true },
    });

    const tokens = await this.issueSession(user.id, meta, dto.rememberMe);

    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
      this.prisma.loginHistory.create({
        data: {
          identifier: dto.identifier,
          userId: user.id,
          success: true,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          deviceFingerprint: meta.deviceFingerprint,
        },
      }),
    ]);
    await this.audit.log({ userId: user.id, action: 'auth.login', ipAddress: meta.ipAddress });

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        fullName: user.fullName,
        role: user.role.name,
      },
    };
  }

  // ---- Session / token issuance ------------------------------------------
  private async issueSession(
    userId: string,
    meta: RequestMeta,
    rememberMe: boolean,
  ): Promise<TokenPair> {
    const accessTtl = this.config.get<number>('jwt.accessTtl')!;
    const baseRefreshTtl = this.config.get<number>('jwt.refreshTtl')!;
    const refreshTtl = rememberMe ? baseRefreshTtl : Math.min(baseRefreshTtl, 86400);

    // Random session id decouples the refresh token value from its DB identity.
    const rawRefresh = this.crypto.randomHex(48);
    const session = await this.prisma.session.create({
      data: {
        userId,
        refreshTokenHash: this.crypto.hmac(rawRefresh),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        deviceFingerprint: meta.deviceFingerprint,
        expiresAt: new Date(Date.now() + refreshTtl * 1000),
      },
    });

    const accessToken = await this.jwt.signAsync(
      { sub: userId, sid: session.id },
      { secret: this.config.get('jwt.accessSecret'), expiresIn: accessTtl },
    );
    // Refresh token carries the session id + raw secret; raw secret is only stored hashed.
    const refreshToken = `${session.id}.${rawRefresh}`;

    return { accessToken, refreshToken, accessTtl, refreshTtl };
  }

  // ---- Refresh (with rotation + reuse detection) --------------------------
  async refresh(refreshToken: string | undefined, meta: RequestMeta): Promise<TokenPair> {
    if (!refreshToken) throw new UnauthorizedException('Missing refresh token');
    const [sessionId, rawRefresh] = refreshToken.split('.');
    if (!sessionId || !rawRefresh) throw new UnauthorizedException('Malformed refresh token');

    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session expired');
    }

    const providedHash = this.crypto.hmac(rawRefresh);
    if (session.isRevoked || session.refreshTokenHash !== providedHash) {
      // Token reuse / replay: revoke everything for this user as a precaution.
      await this.prisma.session.updateMany({
        where: { userId: session.userId },
        data: { isRevoked: true },
      });
      await this.audit.log({
        userId: session.userId,
        action: 'auth.refresh_reuse_detected',
        ipAddress: meta.ipAddress,
      });
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    // Rotate: revoke this session and issue a fresh one.
    await this.prisma.session.update({
      where: { id: session.id },
      data: { isRevoked: true },
    });
    return this.issueSession(session.userId, meta, true);
  }

  // ---- Logout -------------------------------------------------------------
  async logout(sessionId: string, userId: string, meta: RequestMeta) {
    await this.prisma.session.updateMany({
      where: { id: sessionId },
      data: { isRevoked: true },
    });
    await this.audit.log({ userId, action: 'auth.logout', ipAddress: meta.ipAddress });
  }

  // ---- 2FA management -----------------------------------------------------
  async begin2faSetup(userId: string, accountLabel: string) {
    const secret = authenticator.generateSecret();
    const otpauth = authenticator.keyuri(accountLabel, 'GraduationSystem', secret);
    // Store encrypted but keep disabled until verified.
    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorSecret: this.crypto.encrypt(secret), twoFactorEnabled: false },
    });
    return { secret, otpauth };
  }

  async confirm2fa(userId: string, code: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.twoFactorSecret) throw new ForbiddenException('2FA setup not started');
    const secret = this.crypto.decrypt(user.twoFactorSecret);
    if (!authenticator.verify({ token: code, secret })) {
      throw new UnauthorizedException('Invalid 2FA code');
    }
    await this.prisma.user.update({ where: { id: userId }, data: { twoFactorEnabled: true } });
    await this.audit.log({ userId, action: 'auth.2fa_enabled' });
    return { enabled: true };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { role: { include: { permissions: { include: { permission: true } } } } },
    });
    if (!user) throw new UnauthorizedException();
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      role: user.role.name,
      twoFactorEnabled: user.twoFactorEnabled,
      permissions: user.role.permissions.map((rp) => rp.permission.key),
    };
  }
}
