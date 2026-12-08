import * as bcrypt from 'bcrypt';

const SALT_ROUNDS = 12;

export const generateHashPassword = (password: string): Promise<string> =>
  bcrypt.hash(password, SALT_ROUNDS);

export const compareHashPassword = (password: string, hashedPassword: string): Promise<boolean> =>
  bcrypt.compare(password, hashedPassword);
