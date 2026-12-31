import 'reflect-metadata';
import dotenv from 'dotenv';
import { AppDataSource } from './data-source.js';
import { AdminEntity, AdminRole } from '../modules/admin/entities/admin.entity.js';
import { AdminRefreshToken } from '../modules/admin/entities/admin-refresh-token.entity.js';
import { generateHashPassword } from '../utils/password.utils.js';

dotenv.config();

async function seedAdmin() {
  const email = (process.env.ADMIN_SEED_EMAIL ?? process.argv[2] ?? '')
    .trim()
    .toLowerCase();
  const password = process.env.ADMIN_SEED_PASSWORD ?? process.argv[3] ?? '';
  const name = (
    process.env.ADMIN_SEED_NAME ??
    process.argv[4] ??
    'Platform Admin'
  ).trim();

  if (!email || !password) {
    console.error(
      'Usage: ADMIN_SEED_EMAIL=... ADMIN_SEED_PASSWORD=... [ADMIN_SEED_NAME=...] npm run seed:admin',
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('Admin password must be at least 8 characters long.');
    process.exit(1);
  }

  await AppDataSource.initialize();

  try {
    const repo = AppDataSource.getRepository(AdminEntity);
    const refreshRepo = AppDataSource.getRepository(AdminRefreshToken);

    // Match by email first, otherwise override the primary SUPER_ADMIN row
    // so changing email in the seed script replaces credentials instead of
    // leaving a duplicate admin row behind. Only touches the `admins` table.
    const existingByEmail = await repo.findOne({ where: { email } });
    const existing =
      existingByEmail ??
      (await repo.findOne({
        where: { role: AdminRole.SUPER_ADMIN },
        order: { createdAt: 'ASC' },
      }));

    const hashedPassword = await generateHashPassword(password);

    if (existing) {
      const previousEmail = existing.email;
      existing.name = name;
      existing.email = email;
      existing.password = hashedPassword;
      existing.role = AdminRole.SUPER_ADMIN;
      existing.isActive = true;
      existing.isEmailVerified = false;
      existing.emailVerificationOtpHash = null;
      existing.emailVerificationOtpExpiresAt = null;
      existing.emailVerificationOtpAttempts = 0;
      existing.passwordChangeOtpHash = null;
      existing.passwordChangeOtpExpiresAt = null;
      existing.passwordChangeOtpAttempts = 0;
      await repo.save(existing);

      // Clear stale sessions for this admin so the next login uses the new credentials.
      await refreshRepo.delete({ adminId: existing.id });

      console.log(
        previousEmail === email
          ? `Overrode existing admin in "admins" table (email verification required): ${email}`
          : `Overrode existing admin in "admins" table (${previousEmail} -> ${email}, email verification required).`,
      );
    } else {
      await repo.save(
        repo.create({
          name,
          email,
          password: hashedPassword,
          role: AdminRole.SUPER_ADMIN,
          isActive: true,
          isEmailVerified: false,
        }),
      );
      console.log(
        `Created new SUPER_ADMIN in "admins" table (email verification required): ${email}`,
      );
    }
  } finally {
    await AppDataSource.destroy();
  }
}

await seedAdmin();
