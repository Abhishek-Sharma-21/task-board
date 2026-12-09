import {
  Controller,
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
import { AuthService } from './auth.service.js';
import { JwtGuard } from './guards/jwt.guard.js';
import { refreshTokenExpiry } from '../../utils/generate-refresh-token-expiry.js';

const isProduction = process.env.NODE_ENV === 'production';

const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? ('none' as const) : ('lax' as const),
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async login(
    @Res({ passthrough: true }) response: Response,
    @Body() signInDto: SignInDto,
  ) {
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
    return { ...rest, refreshTokenExpiresAt: refreshTokenExpiry() };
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

  @Post('logout')
  async logout(
    @Res({ passthrough: true }) response: Response,
    @Req() request: Request,
  ) {
    const refreshToken = request.cookies?.['task-board_refreshToken'];

    response.clearCookie('task-board_refreshToken', {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      path: '/',
    });

    return this.authService.logout(refreshToken);
  }

  @Post('refresh')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  async refreshToken(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    // 1. Get refresh token from cookie
    const refreshToken = request.cookies?.['task-board_refreshToken'];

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

    // 5. Return only access token
    return {
      accessToken: result.accessToken,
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
