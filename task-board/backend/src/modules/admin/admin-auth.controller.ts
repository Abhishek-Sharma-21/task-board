import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { isAllowedBrowserOrigin } from '../../config/origin-policy.js';
import {
  ADMIN_REFRESH_COOKIE_NAME,
  getAdminRefreshCookieOptions,
} from './admin.constants.js';
import { AdminAuthService } from './admin-auth.service.js';
import {
  AdminAuditService,
  extractRequestAuditMeta,
} from './admin-audit.service.js';
import { AdminAuditAction } from './entities/admin-audit-log.entity.js';
import { AdminLoginDto } from './dto/admin-login.dto.js';
import {
  ChangeAdminPasswordDto,
  UpdateAdminProfileDto,
  VerifyAdminEmailOtpDto,
} from './dto/update-admin-account.dto.js';
import { AdminJwtGuard } from './guards/admin-jwt.guard.js';
import { AdminEmailVerifiedGuard } from './guards/admin-email-verified.guard.js';

@Controller('admin/auth')
export class AdminAuthController {
  constructor(
    private readonly adminAuthService: AdminAuthService,
    private readonly auditService: AdminAuditService,
  ) {}

  @Post('login')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async login(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body() dto: AdminLoginDto,
  ) {
    if (!isAllowedBrowserOrigin(request.headers.origin)) {
      throw new ForbiddenException('Untrusted browser origin');
    }

    const meta = extractRequestAuditMeta(request);

    try {
      const result = await this.adminAuthService.login(dto);
      response.cookie(
        ADMIN_REFRESH_COOKIE_NAME,
        result.refreshToken,
        getAdminRefreshCookieOptions(),
      );

      void this.auditService.log({
        adminId: result.admin.id,
        adminEmail: result.admin.email,
        adminName: result.admin.name,
        action: AdminAuditAction.ADMIN_LOGIN,
        targetType: 'ADMIN',
        targetId: result.admin.id,
        targetLabel: result.admin.email,
        ...meta,
      });

      const { refreshToken: _refreshToken, ...rest } = result;
      return rest;
    } catch (error) {
      void this.auditService.log({
        adminId: null,
        adminEmail: dto.email.trim().toLowerCase(),
        action: AdminAuditAction.ADMIN_LOGIN_FAILED,
        targetType: 'ADMIN',
        targetLabel: dto.email.trim().toLowerCase(),
        metadata: {
          reason:
            error instanceof Error ? error.message : 'Invalid credentials',
        },
        ...meta,
      });
      throw error;
    }
  }

  @Post('refresh')
  @Throttle({ default: { ttl: 60000, limit: 15 } })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = request.cookies?.[ADMIN_REFRESH_COOKIE_NAME];
    if (refreshToken && !isAllowedBrowserOrigin(request.headers.origin)) {
      throw new ForbiddenException('Untrusted browser origin');
    }

    if (!refreshToken || typeof refreshToken !== 'string') {
      throw new UnauthorizedException('Invalid or expired admin refresh token');
    }

    const authHeader = request.headers.authorization;
    const accessToken =
      typeof authHeader === 'string' && /^Bearer\s+/i.test(authHeader)
        ? authHeader.replace(/^Bearer\s+/i, '').trim()
        : undefined;

    const result = await this.adminAuthService.refresh(
      refreshToken,
      accessToken || undefined,
    );

    response.cookie(
      ADMIN_REFRESH_COOKIE_NAME,
      result.refreshToken,
      getAdminRefreshCookieOptions(),
    );

    return {
      accessToken: result.accessToken,
      admin: result.admin,
    };
  }

  @Post('logout')
  @Throttle({ default: { ttl: 60000, limit: 15 } })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = request.cookies?.[ADMIN_REFRESH_COOKIE_NAME];
    if (refreshToken && !isAllowedBrowserOrigin(request.headers.origin)) {
      throw new ForbiddenException('Untrusted browser origin');
    }

    const { maxAge: _maxAge, ...clearCookieOptions } =
      getAdminRefreshCookieOptions();
    response.clearCookie(ADMIN_REFRESH_COOKIE_NAME, clearCookieOptions);

    const result = await this.adminAuthService.logout(
      typeof refreshToken === 'string' ? refreshToken : undefined,
    );

    if (result.admin) {
      void this.auditService.log({
        adminId: result.admin.id,
        adminEmail: result.admin.email,
        adminName: result.admin.name,
        action: AdminAuditAction.ADMIN_LOGOUT,
        targetType: 'ADMIN',
        targetId: result.admin.id,
        targetLabel: result.admin.email,
        ...extractRequestAuditMeta(request),
      });
    }

    return { message: result.message };
  }

  @Get('me')
  @UseGuards(AdminJwtGuard)
  async me(@Req() request: Request & { admin?: { sub: string } }) {
    const adminId = request.admin?.sub;
    if (!adminId) {
      throw new UnauthorizedException();
    }
    const admin = await this.adminAuthService.getCurrentAdmin(adminId);
    return { admin };
  }

  @Post('send-verification-otp')
  @UseGuards(AdminJwtGuard)
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async sendVerificationOtp(
    @Req() request: Request & { admin?: { sub: string } },
  ) {
    if (!isAllowedBrowserOrigin(request.headers.origin)) {
      throw new ForbiddenException('Untrusted browser origin');
    }

    const adminId = request.admin?.sub;
    if (!adminId) {
      throw new UnauthorizedException();
    }

    return this.adminAuthService.sendEmailVerificationOtp(adminId);
  }

  @Post('verify-email')
  @UseGuards(AdminJwtGuard)
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  async verifyEmail(
    @Req() request: Request & { admin?: { sub: string } },
    @Body() dto: VerifyAdminEmailOtpDto,
  ) {
    if (!isAllowedBrowserOrigin(request.headers.origin)) {
      throw new ForbiddenException('Untrusted browser origin');
    }

    const adminId = request.admin?.sub;
    if (!adminId) {
      throw new UnauthorizedException();
    }

    const result = await this.adminAuthService.verifyEmailOtp(adminId, dto);

    void this.auditService.log({
      adminId: result.admin.id,
      adminEmail: result.admin.email,
      adminName: result.admin.name,
      action: AdminAuditAction.ADMIN_EMAIL_VERIFIED,
      targetType: 'ADMIN',
      targetId: result.admin.id,
      targetLabel: result.admin.email,
      ...extractRequestAuditMeta(request),
    });

    return result;
  }

  @Patch('profile')
  @UseGuards(AdminJwtGuard, AdminEmailVerifiedGuard)
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  async updateProfile(
    @Req() request: Request & { admin?: { sub: string } },
    @Body() dto: UpdateAdminProfileDto,
  ) {
    if (!isAllowedBrowserOrigin(request.headers.origin)) {
      throw new ForbiddenException('Untrusted browser origin');
    }

    const adminId = request.admin?.sub;
    if (!adminId) {
      throw new UnauthorizedException();
    }

    const result = await this.adminAuthService.updateProfile(adminId, dto);
    if ('changes' in result && result.changes) {
      void this.auditService.log({
        adminId: result.admin.id,
        adminEmail: result.admin.email,
        adminName: result.admin.name,
        action: AdminAuditAction.ADMIN_PROFILE_UPDATED,
        targetType: 'ADMIN',
        targetId: result.admin.id,
        targetLabel: result.admin.email,
        metadata: result.changes,
        ...extractRequestAuditMeta(request),
      });
    }

    return {
      message: result.message,
      admin: result.admin,
      accessToken: result.accessToken,
    };
  }

  @Post('request-password-otp')
  @UseGuards(AdminJwtGuard, AdminEmailVerifiedGuard)
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async requestPasswordOtp(
    @Req() request: Request & { admin?: { sub: string; email: string; name: string } },
  ) {
    if (!isAllowedBrowserOrigin(request.headers.origin)) {
      throw new ForbiddenException('Untrusted browser origin');
    }

    const adminId = request.admin?.sub;
    if (!adminId) {
      throw new UnauthorizedException();
    }

    const result = await this.adminAuthService.requestPasswordChangeOtp(adminId);

    if (request.admin) {
      void this.auditService.log({
        adminId: request.admin.sub,
        adminEmail: request.admin.email,
        adminName: request.admin.name,
        action: AdminAuditAction.ADMIN_PASSWORD_OTP_SENT,
        targetType: 'ADMIN',
        targetId: request.admin.sub,
        targetLabel: request.admin.email,
        ...extractRequestAuditMeta(request),
      });
    }

    return result;
  }

  @Post('change-password')
  @UseGuards(AdminJwtGuard, AdminEmailVerifiedGuard)
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async changePassword(
    @Req() request: Request & { admin?: { sub: string } },
    @Res({ passthrough: true }) response: Response,
    @Body() dto: ChangeAdminPasswordDto,
  ) {
    if (!isAllowedBrowserOrigin(request.headers.origin)) {
      throw new ForbiddenException('Untrusted browser origin');
    }

    const adminId = request.admin?.sub;
    if (!adminId) {
      throw new UnauthorizedException();
    }

    const result = await this.adminAuthService.changePassword(adminId, dto);
    response.cookie(
      ADMIN_REFRESH_COOKIE_NAME,
      result.refreshToken,
      getAdminRefreshCookieOptions(),
    );

    void this.auditService.log({
      adminId: result.admin.id,
      adminEmail: result.admin.email,
      adminName: result.admin.name,
      action: AdminAuditAction.ADMIN_PASSWORD_CHANGED,
      targetType: 'ADMIN',
      targetId: result.admin.id,
      targetLabel: result.admin.email,
      metadata: { otherSessionsRevoked: true },
      ...extractRequestAuditMeta(request),
    });

    const { refreshToken: _refreshToken, ...rest } = result;
    return rest;
  }
}
