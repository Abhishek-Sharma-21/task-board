import { randomBytes } from 'node:crypto';

export const generateRefreshToken = (): string => randomBytes(64).toString('hex');
