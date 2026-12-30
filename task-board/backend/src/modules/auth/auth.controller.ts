import {
  Controller,
  ForbiddenException,
  Get,
  Post,
  Body,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { SignInDto } from './dto/signin.dto.js';
import { SignUpDto } from './dto/signup.dto.js';
import { VerifyEmailDto } from './dto/verify-email.dto.js';
import { ResendVerificationDto } from './dto/resend-verification.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { VerifyResetOtpDto } from './dto/verify-reset-otp.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { AuthService } from './auth.service.js';
import { JwtGuard } from './guards/jwt.guard.js';
import { refreshTokenExpiry } from '../../utils/generate-refresh-token-expiry.js';
import { isAllowedBrowserOrigin } from '../../config/origin-policy.js';
import { RefreshDto } from './dto/refresh-token.dto.js';

const isProduction = process.env.NODE_ENV === 'production';

export function getRefreshCookieOptions(production = isProduction) {
  return {
    httpOnly: true,
    secure: production,
    sameSite: production ? ('none' as const) : ('lax' as const),
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

const REFRESH_COOKIE_OPTIONS = getRefreshCookieOptions();

/** Mobile clients cannot rely on cookies surviving app restarts (React Native
 *  keeps its cookie jar in memory only), so they opt in via this header to
 *  receive/present the rotating refresh token in SecureStore via the body.
 *  Browser clients never send it and keep the httpOnly-cookie flow. */
function isMobileClient(request: Request): boolean {
  return request.headers['x-mobile-client'] === '1' && !request.headers.origin;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async login(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body() signInDto: SignInDto,
  ) {
    if (!isMobileClient(request) && !isAllowedBrowserOrigin(request.headers.origin)) {
      throw new ForbiddenException('Untrusted browser origin');
    }

    const result = await this.authService.signin(signInDto);

    if ('requiresEmailVerification' in result) {
      return result;
    }

    response.cookie(
      'task-board_refreshToken',
      result.refreshToken,
      REFRESH_COOKIE_OPTIONS,
    );
    const { refreshToken, ...rest } = result;
    return {
      ...rest,
      refreshTokenExpiresAt: refreshTokenExpiry(),
      // Mobile (SecureStore) clients also receive the token in the body.
      ...(isMobileClient(request) ? { refreshToken } : {}),
    };
  }

  @Post('register')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async register(@Body() signUpDto: SignUpDto) {
    return this.authService.signUp(signUpDto);
  }

  @Post('verify-email')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto);
  }

  @Post('resend-verification')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async resendVerification(@Body() dto: ResendVerificationDto) {
    return this.authService.resendVerificationOtp(dto);
  }

  @Post('forgot-password')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.requestPasswordReset(dto);
  }

  @Post('verify-reset-otp')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  async verifyResetOtp(@Body() dto: VerifyResetOtpDto) {
    return this.authService.verifyPasswordResetOtp(dto);
  }

  @Post('reset-password')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('logout')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  async logout(
    @Res({ passthrough: true }) response: Response,
    @Req() request: Request,
    @Body() body?: RefreshDto,
  ) {
    const refreshToken =
      body?.refreshToken ?? request.cookies?.['task-board_refreshToken'];

    if (!body?.refreshToken && refreshToken && !isAllowedBrowserOrigin(request.headers.origin)) {
      throw new ForbiddenException('Untrusted browser origin');
    }

    const { maxAge: _maxAge, ...clearCookieOptions } = REFRESH_COOKIE_OPTIONS;
    response.clearCookie('task-board_refreshToken', clearCookieOptions);

    return this.authService.logout(refreshToken);
  }

  @Post('refresh')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  async refreshToken(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body() body?: RefreshDto,
  ) {
    // 1. Get refresh token from body (mobile SecureStore) or cookie (web)
    const refreshToken =
      body?.refreshToken ?? request.cookies?.['task-board_refreshToken'];

    if (!body?.refreshToken && refreshToken && !isAllowedBrowserOrigin(request.headers.origin)) {
      throw new ForbiddenException('Untrusted browser origin');
    }

    if (!refreshToken) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // 2. Get access token from header (optional)
    const accessToken = request.headers.authorization?.replace('Bearer ', '');

    // 3. Generate new tokens
    const result = await this.authService.refreshTokenRotate(
      { refreshToken },
      accessToken,
    );

    // 4. Update refresh token cookie
    response.cookie('task-board_refreshToken', result.refreshToken, {
      ...REFRESH_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    // 5. Return access token; mobile clients also get the rotated refresh
    // token in the body so they can persist it in SecureStore.
    return {
      accessToken: result.accessToken,
      ...(isMobileClient(request) ? { refreshToken: result.refreshToken } : {}),
    };
  }

  @Get('me')
  @UseGuards(JwtGuard)
  async me(@Req() request: Request & { user?: { sub: string } }) {
    const userId = request.user?.sub;
    if (!userId) throw new UnauthorizedException();
    const user = await this.authService.CurrentUser(userId);
    return { user };
  }
}
