import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, randomInt, timingSafeEqual } from 'crypto';

import { UserEntity } from '../user/entities/user.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { Organization, WorkspaceType } from '../organizations/entities/organization.entity.js';
import { OrganizationMember, OrganizationRole } from '../organizations/entities/organization-member.entity.js';

import { generateJwtToken, verifyJwtToken } from '../../utils/generate-jwt.js';
import { generateRefreshToken } from '../../utils/generate-refresh-token.js';
import {
  compareHashPassword,
  generateHashPassword,
} from '../../utils/password.utils.js';
import { SignInDto } from './dto/signin.dto.js';
import { SignUpDto } from './dto/signup.dto.js';
import { RefreshDto } from './dto/refresh-token.dto.js';
import { refreshTokenExpiry } from '../../utils/generate-refresh-token-expiry.js';
import { hashRefreshToken } from '../../utils/hash-refresh-token.js';
import { EmailService } from '../../email/email.service.js';
import { VerifyEmailDto } from './dto/verify-email.dto.js';
import { ResendVerificationDto } from './dto/resend-verification.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { VerifyResetOtpDto } from './dto/verify-reset-otp.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly verificationOtpTtlMs = 10 * 60 * 1000;
  private readonly verificationOtpResendCooldownMs = 60 * 1000;
  private readonly verificationOtpMaxAttempts = 5;
  private readonly passwordResetOtpTtlMs = 10 * 60 * 1000;
  private readonly passwordResetOtpResendCooldownMs = 60 * 1000;
  private readonly passwordResetOtpMaxAttempts = 5;
  private readonly passwordResetTokenTtlMs = 15 * 60 * 1000;

  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,

    @InjectRepository(RefreshToken)
    private readonly refreshRepo: Repository<RefreshToken>,

    private readonly jwtService: JwtService,
    private readonly emailService: EmailService,

    @Optional()
    @InjectRepository(Organization)
    private readonly orgRepo?: Repository<Organization>,

    @Optional()
    @InjectRepository(OrganizationMember)
    private readonly orgMemberRepo?: Repository<OrganizationMember>,
  ) {}

  private generateOtp(): string {
    return String(randomInt(100000, 1000000));
  }

  private hashesMatch(actualHash: string, expectedHash: string): boolean {
    const a = Buffer.from(actualHash, 'utf8');
    const b = Buffer.from(expectedHash, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  private async issueVerificationOtp(user: UserEntity) {
    const otp = this.generateOtp();
    user.emailVerificationOtpHash = hashRefreshToken(otp);
    user.emailVerificationOtpExpiresAt = new Date(Date.now() + this.verificationOtpTtlMs);
    user.emailVerificationOtpAttempts = 0;
    await this.userRepo.save(user);
    await this.emailService.sendVerificationOtpEmail(user.email, otp, user.emailVerificationOtpExpiresAt);
  }

  private async issueVerificationOtpIfNeeded(user: UserEntity) {
    const lastIssuedAt =
      user.emailVerificationOtpHash && user.emailVerificationOtpExpiresAt
        ? user.emailVerificationOtpExpiresAt.getTime() - this.verificationOtpTtlMs
        : null;

    if (
      lastIssuedAt !== null &&
      Date.now() - lastIssuedAt < this.verificationOtpResendCooldownMs
    ) {
      return;
    }

    await this.issueVerificationOtp(user);
  }

  // LOGIN
  public async signin(dto: SignInDto) {
    const { email, password } = dto;

    // 1. Find user
    const existUser = await this.userRepo.findOne({
      where: { email },
    });

    if (!existUser) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // 2. Compare password
    const matchPassword = await compareHashPassword(
      password,
      existUser.password,
    );

    if (!matchPassword) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!existUser.isActive) {
      throw new UnauthorizedException(
        'Your account has been deactivated. Please contact an administrator.',
      );
    }

    if (!existUser.isEmailVerified) {
      await this.issueVerificationOtpIfNeeded(existUser);

      return {
        status: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Email verification required. Please enter the OTP sent to your email.',
        requiresEmailVerification: true,
        email: existUser.email,
      };
    }

    // 3. Generate access token
    const accessToken = await generateJwtToken(this.jwtService, {
      sub: existUser.id,
      email: existUser.email,
    });

    // 4. Generate refresh token
    const refreshToken = generateRefreshToken();

    const expiresAt = refreshTokenExpiry();

    // 5. Save hashed refresh token
    await this.refreshRepo.save({
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt,
      user: { id: existUser.id },
    });

    // 6. Return response
    return {
      message: 'Login successful',
      user: {
        id: existUser.id,
        name: existUser.name,
        email: existUser.email,
        platformRole: existUser.platformRole,
        isEmailVerified: existUser.isEmailVerified,
      },
      accessToken,
      refreshToken,
      refreshTokenExpiresAt: expiresAt,
    };
  }

  // SIGNUP
  public async signUp(dto: SignUpDto) {
    const existingUser = await this.userRepo.findOne({
      where: { email: dto.email },
    });

    if (existingUser) {
      if (existingUser.isEmailVerified) {
        throw new ConflictException('User already exists');
      }

      existingUser.name = dto.name;
      existingUser.password = await generateHashPassword(dto.password);
      await this.issueVerificationOtp(existingUser);

      return {
        message: 'Account exists but email is not verified. A new verification OTP has been sent.',
        requiresEmailVerification: true,
        user: {
          id: existingUser.id,
          name: existingUser.name,
          email: existingUser.email,
          isEmailVerified: existingUser.isEmailVerified,
        },
      };
    }

    const hashedPassword = await generateHashPassword(dto.password);

    const user = await this.userRepo.save({
      name: dto.name,
      email: dto.email,
      password: hashedPassword,
      isEmailVerified: false,
    });

    if (this.orgRepo && this.orgMemberRepo) {
      const existingPersonal = await this.orgRepo.findOne({
        where: { ownerId: user.id, workspaceType: WorkspaceType.PERSONAL },
      });
      if (!existingPersonal) {
        const personal = await this.orgRepo.save(
          this.orgRepo.create({
            name: 'My Space',
            description: 'Personal workspace',
            workspaceType: WorkspaceType.PERSONAL,
            ownerId: user.id,
          }),
        );
        await this.orgMemberRepo.save(
          this.orgMemberRepo.create({
            userId: user.id,
            organizationId: personal.id,
            role: OrganizationRole.OWNER,
          }),
        );
      }
    }

    await this.issueVerificationOtp(user);

    return {
      message: 'User registered successfully. Verification OTP sent to your email.',
      requiresEmailVerification: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        platformRole: user.platformRole,
        isEmailVerified: user.isEmailVerified,
        createdAt: user.createdAt,
      },
    };
  }

  public async verifyEmail(dto: VerifyEmailDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.userRepo.findOne({ where: { email } });

    if (!user) {
      throw new BadRequestException('Invalid email or OTP');
    }

    if (user.isEmailVerified) {
      return { message: 'Email is already verified' };
    }

    if (!user.emailVerificationOtpHash || !user.emailVerificationOtpExpiresAt) {
      throw new BadRequestException('No verification OTP found. Please request a new OTP.');
    }

    if (user.emailVerificationOtpExpiresAt <= new Date()) {
      throw new BadRequestException('OTP has expired. Please request a new OTP.');
    }

    if (user.emailVerificationOtpAttempts >= this.verificationOtpMaxAttempts) {
      throw new BadRequestException('Too many invalid attempts. Please request a new OTP.');
    }

    const otpHash = hashRefreshToken(dto.otp.trim());
    if (otpHash !== user.emailVerificationOtpHash) {
      user.emailVerificationOtpAttempts += 1;
      await this.userRepo.save(user);
      throw new BadRequestException('Invalid email or OTP');
    }

    user.isEmailVerified = true;
    user.emailVerificationOtpHash = null;
    user.emailVerificationOtpExpiresAt = null;
    user.emailVerificationOtpAttempts = 0;
    await this.userRepo.save(user);

    return {
      message: 'Email verified successfully. You can now log in.',
    };
  }

  public async resendVerificationOtp(dto: ResendVerificationDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.userRepo.findOne({ where: { email } });
    const genericResponse = {
      message: 'If the account exists and is unverified, a new verification OTP has been sent.',
    };

    if (!user || user.isEmailVerified) return genericResponse;

    await this.issueVerificationOtpIfNeeded(user);
    return genericResponse;
  }

  public async requestPasswordReset(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const genericResponse = {
      message: 'If an account with that email exists, a password reset OTP has been sent.',
    };

    const user = await this.userRepo.findOne({ where: { email } });
    if (!user) return genericResponse;

    const lastIssuedAt =
      user.passwordResetOtpHash && user.passwordResetOtpExpiresAt
        ? user.passwordResetOtpExpiresAt.getTime() - this.passwordResetOtpTtlMs
        : null;

    if (
      lastIssuedAt !== null &&
      Date.now() - lastIssuedAt < this.passwordResetOtpResendCooldownMs
    ) {
      return genericResponse;
    }

    const otp = this.generateOtp();
    const expiresAt = new Date(Date.now() + this.passwordResetOtpTtlMs);
    user.passwordResetOtpHash = hashRefreshToken(otp);
    user.passwordResetOtpExpiresAt = expiresAt;
    user.passwordResetOtpAttempts = 0;
    user.passwordResetTokenHash = null;
    user.passwordResetTokenExpiresAt = null;
    await this.userRepo.save(user);

    try {
      await this.emailService.sendPasswordResetOtpEmail(user.email, otp, expiresAt);
    } catch (error) {
      this.logger.error(
        `Failed to send password reset OTP email to ${user.email}`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    return genericResponse;
  }

  public async verifyPasswordResetOtp(dto: VerifyResetOtpDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.userRepo.findOne({ where: { email } });

    if (!user) {
      throw new BadRequestException('Invalid email or OTP');
    }

    if (!user.passwordResetOtpHash || !user.passwordResetOtpExpiresAt) {
      throw new BadRequestException('No password reset OTP found. Please request a new OTP.');
    }

    if (user.passwordResetOtpExpiresAt <= new Date()) {
      throw new BadRequestException('OTP has expired. Please request a new OTP.');
    }

    if (user.passwordResetOtpAttempts >= this.passwordResetOtpMaxAttempts) {
      throw new BadRequestException('Too many invalid attempts. Please request a new OTP.');
    }

    const otpHash = hashRefreshToken(dto.otp.trim());
    if (!this.hashesMatch(otpHash, user.passwordResetOtpHash)) {
      user.passwordResetOtpAttempts += 1;
      await this.userRepo.save(user);
      throw new BadRequestException('Invalid email or OTP');
    }

    const resetToken = randomBytes(32).toString('hex');
    const resetTokenExpiresAt = new Date(Date.now() + this.passwordResetTokenTtlMs);

    user.passwordResetOtpHash = null;
    user.passwordResetOtpExpiresAt = null;
    user.passwordResetOtpAttempts = 0;
    user.passwordResetTokenHash = hashRefreshToken(resetToken);
    user.passwordResetTokenExpiresAt = resetTokenExpiresAt;
    await this.userRepo.save(user);

    return {
      message: 'OTP verified. You can now set a new password.',
      resetToken,
      expiresAt: resetTokenExpiresAt.toISOString(),
    };
  }

  public async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = hashRefreshToken(dto.resetToken.trim());
    const user = await this.userRepo.findOne({
      where: { passwordResetTokenHash: tokenHash },
    });

    if (
      !user ||
      !user.passwordResetTokenExpiresAt ||
      user.passwordResetTokenExpiresAt <= new Date()
    ) {
      throw new BadRequestException(
        'Invalid or expired reset token. Please request a new password reset code.',
      );
    }

    const hashedPassword = await generateHashPassword(dto.newPassword);

    const updateResult = await this.userRepo.update(
      { id: user.id, passwordResetTokenHash: tokenHash },
      {
        password: hashedPassword,
        isEmailVerified: true,
        passwordResetOtpHash: null,
        passwordResetOtpExpiresAt: null,
        passwordResetOtpAttempts: 0,
        passwordResetTokenHash: null,
        passwordResetTokenExpiresAt: null,
        emailVerificationOtpHash: null,
        emailVerificationOtpExpiresAt: null,
        emailVerificationOtpAttempts: 0,
      },
    );

    if ((updateResult.affected ?? 0) !== 1) {
      throw new BadRequestException(
        'Invalid or expired reset token. Please request a new password reset code.',
      );
    }

    await this.refreshRepo.delete({ user: { id: user.id } });

    return {
      message: 'Password updated successfully. You can now sign in.',
    };
  }

  // LOGOUT
  public async logout(refreshToken?: string) {
    if (!refreshToken) {
      throw new BadRequestException('Refresh Token Not Available');
    }

    const tokenHash = hashRefreshToken(refreshToken);

    await this.refreshRepo.delete({ tokenHash });

    return {
      message: 'Logout successful',
    };
  }

  // GET LOGGED-IN USER
  public async CurrentUser(userId: string) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Account is inactive or unavailable');
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      platformRole: user.platformRole,
      isEmailVerified: user.isEmailVerified,
      createdAt: user.createdAt,
    };
  }

  // REFRESH TOKEN ROTATION
  public async refreshTokenRotate(dto: RefreshDto, accessToken?: string) {
    const hashed = hashRefreshToken(dto.refreshToken);

    // 1. Find refresh token
    const token = await this.refreshRepo.findOne({
      where: { tokenHash: hashed },
      relations: { user: true },
    });

    if (!token || token.expiresAt <= new Date() || !token.user?.isActive) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // 2. Verify access token if available
    if (accessToken) {
      const payload = await verifyJwtToken(this.jwtService, accessToken);

      if (payload.sub !== token.user.id) {
        throw new UnauthorizedException('Invalid access token');
      }
    }

    // 3. Generate new tokens
    const newAccessToken = await generateJwtToken(this.jwtService, {
      sub: token.user.id,
      email: token.user.email,
    });

    const newRefreshToken = generateRefreshToken();
    const expiresAt = refreshTokenExpiry();

    const rotation = await this.refreshRepo.update(
      { id: token.id, tokenHash: hashed },
      {
        tokenHash: hashRefreshToken(newRefreshToken),
        expiresAt,
      },
    );

    if ((rotation.affected ?? 0) !== 1) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }
}
