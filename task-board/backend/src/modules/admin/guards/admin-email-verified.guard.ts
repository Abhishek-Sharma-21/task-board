import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

/** Blocks access to admin management tools until the logged-in admin verifies
 *  their email address via OTP. Must be placed after AdminJwtGuard. */
@Injectable()
export class AdminEmailVerifiedGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    if (!request.admin?.isEmailVerified) {
      throw new ForbiddenException(
        'Please verify your admin email address first to unlock this feature.',
      );
    }
    return true;
  }
}
