import { JwtService } from '@nestjs/jwt';

export const generateJwtToken = (
  jwtService: JwtService,
  payload: { sub: string; email: string },
): Promise<string> => jwtService.signAsync(payload);

export const verifyJwtToken = (
  jwtService: JwtService,
  token: string,
): Promise<{ sub: string; email: string }> =>
  jwtService.verifyAsync(token, {
    ignoreExpiration: true,
  });
