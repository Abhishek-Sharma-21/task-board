import { appConfig } from '../config/app.config.js';

export const refreshTokenExpiry = (): Date => {
  const raw = appConfig.jwtRefreshExpiresIn;
  const match = /^(\d+)([smhd])$/.exec(raw);
  if (!match) {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d;
  }
  const amount = Number(match[1]);
  const unit = match[2];
  const ms =
    unit === 's' ? amount * 1000 :
    unit === 'm' ? amount * 60_000 :
    unit === 'h' ? amount * 3_600_000 :
    amount * 86_400_000;
  return new Date(Date.now() + ms);
};
