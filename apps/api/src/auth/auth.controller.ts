import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import {
  enable2faSchema,
  Enable2faDto,
  loginSchema,
  LoginDto,
} from './auth.schema';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { getRequestMeta } from '../common/request-context';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser, Public } from '../common/decorators';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  private setAuthCookies(res: Response, accessToken: string, refreshToken: string, refreshTtl: number) {
    const secure = this.config.get('env') === 'production';
    // 'lax' (not 'strict') so the refresh cookie is still sent when the frontend
    // (e.g. kelulusan.example.com on Vercel) calls the API on a sibling
    // subdomain (api.example.com). Set COOKIE_DOMAIN to the shared parent
    // (e.g. .example.com) for this to work across subdomains.
    const common = {
      httpOnly: true,
      secure,
      sameSite: 'lax' as const,
      domain: this.config.get<string>('cookieDomain'),
      path: '/',
    };
    res.cookie('access_token', accessToken, { ...common, maxAge: this.config.get<number>('jwt.accessTtl')! * 1000 });
    res.cookie('refresh_token', refreshToken, { ...common, maxAge: refreshTtl * 1000 });
  }

  private clearAuthCookies(res: Response) {
    res.clearCookie('access_token', { path: '/' });
    res.clearCookie('refresh_token', { path: '/' });
  }

  @Public()
  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 attempts / minute / ip
  @UsePipes(new ZodValidationPipe(loginSchema))
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.login(dto, getRequestMeta(req));
    this.setAuthCookies(res, result.accessToken, result.refreshToken, result.refreshTtl);
    return { user: result.user, accessToken: result.accessToken, expiresIn: result.accessTtl };
  }

  @Public()
  @Post('refresh')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const refreshToken =
      (req as any).cookies?.refresh_token || (req.body && req.body.refreshToken);
    const tokens = await this.auth.refresh(refreshToken, getRequestMeta(req));
    this.setAuthCookies(res, tokens.accessToken, tokens.refreshToken, tokens.refreshTtl);
    return { accessToken: tokens.accessToken, expiresIn: tokens.accessTtl };
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  async logout(
    @CurrentUser('sessionId') sessionId: string,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logout(sessionId, userId, getRequestMeta(req));
    this.clearAuthCookies(res);
    return { success: true };
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser('id') userId: string) {
    return this.auth.me(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('2fa/setup')
  setup2fa(@CurrentUser('id') userId: string, @CurrentUser('email') email: string) {
    return this.auth.begin2faSetup(userId, email);
  }

  @UseGuards(JwtAuthGuard)
  @Post('2fa/confirm')
  @UsePipes(new ZodValidationPipe(enable2faSchema))
  confirm2fa(@CurrentUser('id') userId: string, @Body() dto: Enable2faDto) {
    return this.auth.confirm2fa(userId, dto.code);
  }
}
