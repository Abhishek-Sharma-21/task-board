import { randomInt, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { EmailService } from '../../email/email.service.js';
import {
  ADMIN_JWT_SERVICE,
  type AdminJwtPayload,
  getAdminRefreshTokenExpiry,
} from './admin.constants.js';
import { AdminEntity } from './entities/admin.entity.js';
import { AdminRefreshToken } from './entities/admin-refresh-token.entity.js';
import { AdminLoginDto } from './dto/admin-login.dto.js';
import {
  ChangeAdminPasswordDto,
  UpdateAdminProfileDto,
  VerifyAdminEmailOtpDto,
} from './dto/update-admin-account.dto.js';
import {
  compareHashPassword,
  generateHashPassword,
} from '../../utils/password.utils.js';
import { generateRefreshToken } from '../../utils/generate-refresh-token.js';
import { hashRefreshToken } from '../../utils/hash-refresh-token.js';

export interface SafeAdmin {
  id: string;
  name: string;
  email: string;
  role: AdminEntity['role'];
  isActive: boolean;
  isEmailVerified: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
}

function toSafeAdmin(admin: AdminEntity): SafeAdmin {
  return {
    id: admin.id,
    name: admin.name,
    email: admin.email,
    role: admin.role,
    isActive: admin.isActive,
    isEmailVerified: admin.isEmailVerified,
    lastLoginAt: admin.lastLoginAt,
    createdAt: admin.createdAt,
  };
}

@Injectable()
export class AdminAuthService {
  private readonly otpTtlMs = 10 * 60 * 1000;
  private readonly otpCooldownMs = 60 * 1000;
  private readonly otpMaxAttempts = 5;

  constructor(
    @InjectRepository(AdminEntity)
    private readonly adminRepo: Repository<AdminEntity>,
    @InjectRepository(AdminRefreshToken)
    private readonly refreshRepo: Repository<AdminRefreshToken>,
    @Inject(ADMIN_JWT_SERVICE)
    private readonly adminJwtService: JwtService,
    private readonly emailService: EmailService,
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

  private signAccessToken(admin: AdminEntity): Promise<string> {
    const payload: AdminJwtPayload = {
      sub: admin.id,
      email: admin.email,
      role: admin.role,
      type: 'admin',
    };
    return this.adminJwtService.signAsync(payload);
  }

  async login(dto: AdminLoginDto) {
    const email = dto.email.trim().toLowerCase();
    const admin = await this.adminRepo.findOne({ where: { email } });

    if (!admin || !admin.isActive) {
      throw new UnauthorizedException('Invalid admin email or password');
    }

    const passwordMatches = await compareHashPassword(
      dto.password,
      admin.password,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid admin email or password');
    }

    admin.lastLoginAt = new Date();
    await this.adminRepo.save(admin);

    const accessToken = await this.signAccessToken(admin);
    const refreshToken = generateRefreshToken();
    const expiresAt = getAdminRefreshTokenExpiry();

    await this.refreshRepo.save(
      this.refreshRepo.create({
        tokenHash: hashRefreshToken(refreshToken),
        expiresAt,
        adminId: admin.id,
      }),
    );

    return {
      message: 'Admin login successful',
      admin: toSafeAdmin(admin),
      accessToken,
      refreshToken,
      refreshTokenExpiresAt: expiresAt,
    };
  }

  async refresh(refreshToken: string, accessToken?: string) {
    const tokenHash = hashRefreshToken(refreshToken);
    const stored = await this.refreshRepo.findOne({
      where: { tokenHash, revokedAt: IsNull() },
      relations: { admin: true },
    });

    if (!stored || stored.expiresAt <= new Date() || !stored.admin?.isActive) {
      throw new UnauthorizedException('Invalid or expired admin refresh token');
    }

    if (accessToken) {
      try {
        const payload = await this.adminJwtService.verifyAsync<AdminJwtPayload>(
          accessToken,
          { ignoreExpiration: true },
        );
        if (payload.type !== 'admin' || payload.sub !== stored.admin.id) {
          throw new UnauthorizedException('Invalid admin access token');
        }
      } catch {
        throw new UnauthorizedException('Invalid admin access token');
      }
    }

    const newAccessToken = await this.signAccessToken(stored.admin);
    const newRefreshToken = generateRefreshToken();
    const expiresAt = getAdminRefreshTokenExpiry();

    const result = await this.refreshRepo.update(
      { id: stored.id, tokenHash, revokedAt: IsNull() },
      {
        tokenHash: hashRefreshToken(newRefreshToken),
        expiresAt,
      },
    );

    if ((result.affected ?? 0) !== 1) {
      throw new UnauthorizedException('Invalid or expired admin refresh token');
    }

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      admin: toSafeAdmin(stored.admin),
    };
  }

  async logout(refreshToken?: string) {
    let adminSnapshot: { id: string; email: string; name: string } | null = null;
    if (refreshToken) {
      const tokenHash = hashRefreshToken(refreshToken);
      const stored = await this.refreshRepo.findOne({
        where: { tokenHash },
        relations: { admin: true },
      });
      if (stored?.admin) {
        adminSnapshot = {
          id: stored.admin.id,
          email: stored.admin.email,
          name: stored.admin.name,
        };
      }
      await this.refreshRepo.delete({ tokenHash });
    }
    return { message: 'Admin logout successful', admin: adminSnapshot };
  }

  async getCurrentAdmin(adminId: string): Promise<SafeAdmin> {
    const admin = await this.adminRepo.findOne({ where: { id: adminId } });
    if (!admin || !admin.isActive) {
      throw new UnauthorizedException('Admin account not found or inactive');
    }
    return toSafeAdmin(admin);
  }

  async updateProfile(adminId: string, dto: UpdateAdminProfileDto) {
    const admin = await this.adminRepo.findOne({ where: { id: adminId } });
    if (!admin || !admin.isActive) {
      throw new UnauthorizedException('Admin account not found or inactive');
    }

    const emailChanged =
      dto.email !== undefined && dto.email.trim().toLowerCase() !== admin.email;
    const nameChanged =
      dto.name !== undefined && dto.name.trim() !== admin.name;

    if (!emailChanged && !nameChanged) {
      return {
        message: 'No changes to update',
        admin: toSafeAdmin(admin),
        accessToken: await this.signAccessToken(admin),
      };
    }

    const previousEmail = admin.email;
    const previousName = admin.name;

    if (emailChanged) {
      if (!dto.currentPassword) {
        throw new BadRequestException(
          'Current password is required to change your email address',
        );
      }

      const passwordMatches = await compareHashPassword(
        dto.currentPassword,
        admin.password,
      );
      if (!passwordMatches) {
        throw new UnauthorizedException('Current password is incorrect');
      }

      const normalizedEmail = dto.email!.trim().toLowerCase();
      const existing = await this.adminRepo.findOne({
        where: { email: normalizedEmail, id: Not(admin.id) },
      });
      if (existing) {
        throw new ConflictException('Another admin account already uses this email');
      }
      admin.email = normalizedEmail;
    }

    if (nameChanged) {
      admin.name = dto.name!.trim();
    }

    const saved = await this.adminRepo.save(admin);
    return {
      message: 'Admin profile updated successfully',
      admin: toSafeAdmin(saved),
      accessToken: await this.signAccessToken(saved),
      changes: {
        nameChanged,
        emailChanged,
        ...(nameChanged ? { previousName, newName: saved.name } : {}),
        ...(emailChanged ? { previousEmail, newEmail: saved.email } : {}),
      },
    };
  }

  async sendEmailVerificationOtp(adminId: string) {
    const admin = await this.adminRepo.findOne({ where: { id: adminId } });
    if (!admin || !admin.isActive) {
      throw new UnauthorizedException('Admin account not found or inactive');
    }

    if (admin.isEmailVerified) {
      return {
        message: 'Your admin email is already verified.',
        alreadyVerified: true,
        admin: toSafeAdmin(admin),
      };
    }

    const lastIssuedAt =
      admin.emailVerificationOtpHash && admin.emailVerificationOtpExpiresAt
        ? admin.emailVerificationOtpExpiresAt.getTime() - this.otpTtlMs
        : null;

    if (lastIssuedAt !== null && Date.now() - lastIssuedAt < this.otpCooldownMs) {
      const waitSeconds = Math.ceil(
        (this.otpCooldownMs - (Date.now() - lastIssuedAt)) / 1000,
      );
      throw new BadRequestException(
        `Please wait ${waitSeconds}s before requesting another OTP.`,
      );
    }

    const otp = this.generateOtp();
    const expiresAt = new Date(Date.now() + this.otpTtlMs);
    admin.emailVerificationOtpHash = hashRefreshToken(otp);
    admin.emailVerificationOtpExpiresAt = expiresAt;
    admin.emailVerificationOtpAttempts = 0;
    await this.adminRepo.save(admin);

    await this.emailService.sendVerificationOtpEmail(admin.email, otp, expiresAt);

    return {
      message: `Verification OTP sent to ${admin.email}.`,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async verifyEmailOtp(adminId: string, dto: VerifyAdminEmailOtpDto) {
    const admin = await this.adminRepo.findOne({ where: { id: adminId } });
    if (!admin || !admin.isActive) {
      throw new UnauthorizedException('Admin account not found or inactive');
    }

    if (admin.isEmailVerified) {
      return {
        message: 'Your admin email is already verified.',
        admin: toSafeAdmin(admin),
      };
    }

    if (!admin.emailVerificationOtpHash || !admin.emailVerificationOtpExpiresAt) {
      throw new BadRequestException(
        'No verification OTP found. Please request a new code.',
      );
    }

    if (admin.emailVerificationOtpExpiresAt <= new Date()) {
      throw new BadRequestException(
        'Verification OTP has expired. Please request a new code.',
      );
    }

    if (admin.emailVerificationOtpAttempts >= this.otpMaxAttempts) {
      throw new BadRequestException(
        'Too many invalid attempts. Please request a new verification OTP.',
      );
    }

    const providedHash = hashRefreshToken(dto.otp.trim());
    if (!this.hashesMatch(providedHash, admin.emailVerificationOtpHash)) {
      admin.emailVerificationOtpAttempts += 1;
      await this.adminRepo.save(admin);
      throw new BadRequestException('Invalid verification OTP.');
    }

    admin.isEmailVerified = true;
    admin.emailVerificationOtpHash = null;
    admin.emailVerificationOtpExpiresAt = null;
    admin.emailVerificationOtpAttempts = 0;
    const saved = await this.adminRepo.save(admin);

    return {
      message: 'Admin email verified successfully. All features are now unlocked.',
      admin: toSafeAdmin(saved),
    };
  }

  async requestPasswordChangeOtp(adminId: string) {
    const admin = await this.adminRepo.findOne({ where: { id: adminId } });
    if (!admin || !admin.isActive) {
      throw new UnauthorizedException('Admin account not found or inactive');
    }

    const lastIssuedAt =
      admin.passwordChangeOtpHash && admin.passwordChangeOtpExpiresAt
        ? admin.passwordChangeOtpExpiresAt.getTime() - this.otpTtlMs
        : null;

    if (lastIssuedAt !== null && Date.now() - lastIssuedAt < this.otpCooldownMs) {
      const waitSeconds = Math.ceil(
        (this.otpCooldownMs - (Date.now() - lastIssuedAt)) / 1000,
      );
      throw new BadRequestException(
        `Please wait ${waitSeconds}s before requesting another OTP.`,
      );
    }

    const otp = this.generateOtp();
    const expiresAt = new Date(Date.now() + this.otpTtlMs);
    admin.passwordChangeOtpHash = hashRefreshToken(otp);
    admin.passwordChangeOtpExpiresAt = expiresAt;
    admin.passwordChangeOtpAttempts = 0;
    await this.adminRepo.save(admin);

    await this.emailService.sendPasswordResetOtpEmail(admin.email, otp, expiresAt);

    return {
      message: `Password change OTP sent to ${admin.email}.`,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async changePassword(adminId: string, dto: ChangeAdminPasswordDto) {
    const admin = await this.adminRepo.findOne({ where: { id: adminId } });
    if (!admin || !admin.isActive) {
      throw new UnauthorizedException('Admin account not found or inactive');
    }

    const currentMatches = await compareHashPassword(
      dto.currentPassword,
      admin.password,
    );
    if (!currentMatches) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    if (!admin.passwordChangeOtpHash || !admin.passwordChangeOtpExpiresAt) {
      throw new BadRequestException(
        'Please request a password change OTP first.',
      );
    }

    if (admin.passwordChangeOtpExpiresAt <= new Date()) {
      throw new BadRequestException(
        'Password change OTP has expired. Please request a new code.',
      );
    }

    if (admin.passwordChangeOtpAttempts >= this.otpMaxAttempts) {
      throw new BadRequestException(
        'Too many invalid OTP attempts. Please request a new code.',
      );
    }

    const otpHash = hashRefreshToken(dto.otp.trim());
    if (!this.hashesMatch(otpHash, admin.passwordChangeOtpHash)) {
      admin.passwordChangeOtpAttempts += 1;
      await this.adminRepo.save(admin);
      throw new BadRequestException('Invalid password change OTP.');
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException(
        'New password must be different from your current password',
      );
    }

    admin.password = await generateHashPassword(dto.newPassword);
    admin.passwordChangeOtpHash = null;
    admin.passwordChangeOtpExpiresAt = null;
    admin.passwordChangeOtpAttempts = 0;
    const saved = await this.adminRepo.save(admin);

    // Revoke all existing sessions, then issue a fresh pair for this session.
    await this.refreshRepo.delete({ adminId: saved.id });

    const accessToken = await this.signAccessToken(saved);
    const refreshToken = generateRefreshToken();
    const expiresAt = getAdminRefreshTokenExpiry();

    await this.refreshRepo.save(
      this.refreshRepo.create({
        tokenHash: hashRefreshToken(refreshToken),
        expiresAt,
        adminId: saved.id,
      }),
    );

    return {
      message: 'Password updated successfully. Other sessions have been signed out.',
      admin: toSafeAdmin(saved),
      accessToken,
      refreshToken,
    };
  }
}
