import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ADMIN_JWT_SERVICE, type AdminJwtPayload } from '../admin.constants.js';
import { AdminEntity } from '../entities/admin.entity.js';

@Injectable()
export class AdminJwtGuard implements CanActivate {
  constructor(
    @Inject(ADMIN_JWT_SERVICE)
    private readonly adminJwtService: JwtService,
    @InjectRepository(AdminEntity)
    private readonly adminRepo: Repository<AdminEntity>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;
    if (typeof authHeader !== 'string') {
      throw new UnauthorizedException('Admin bearer token is required');
    }

    const match = /^Bearer\s+([^\s]+)$/i.exec(authHeader.trim());
    if (!match?.[1]) {
      throw new UnauthorizedException('Admin bearer token is required');
    }

    let payload: AdminJwtPayload;
    try {
      payload = await this.adminJwtService.verifyAsync<AdminJwtPayload>(match[1]);
    } catch {
      throw new UnauthorizedException('Invalid or expired admin token');
    }

    if (payload.type !== 'admin' || !payload.sub) {
      throw new UnauthorizedException('Invalid admin token');
    }

    const admin = await this.adminRepo.findOne({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        isEmailVerified: true,
      },
    });

    if (!admin || !admin.isActive) {
      throw new UnauthorizedException('Admin account is inactive or unavailable');
    }

    request.admin = {
      sub: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
      isEmailVerified: admin.isEmailVerified,
    };
    return true;
  }
}
