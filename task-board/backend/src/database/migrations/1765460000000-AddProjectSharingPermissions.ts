import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProjectSharingPermissions1765460000000
  implements MigrationInterface
{
  name = 'AddProjectSharingPermissions1765460000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "project_members"
      ADD COLUMN IF NOT EXISTS "canRead" boolean NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS "canCreate" boolean NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS "canEdit" boolean NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS "canDelete" boolean NOT NULL DEFAULT true;
    `);

    await queryRunner.query(`
      UPDATE "project_members"
      SET "canCreate" = false, "canEdit" = false, "canDelete" = false
      WHERE "role" = 'Viewer';
    `);

    await queryRunner.query(`
      ALTER TABLE "project_invitations"
      ADD COLUMN IF NOT EXISTS "tokenHash" character varying(64),
      ADD COLUMN IF NOT EXISTS "canRead" boolean NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS "canCreate" boolean NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS "canEdit" boolean NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS "canDelete" boolean NOT NULL DEFAULT true;
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_project_invitations_token_hash"
      ON "project_invitations" ("tokenHash")
      WHERE "tokenHash" IS NOT NULL;
    `);
    await queryRunner.query(`
      UPDATE "project_invitations"
      SET "status" = 'Expired'
      WHERE "status" = 'Pending' AND "tokenHash" IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_project_invitations_token_hash";`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_invitations" DROP COLUMN IF EXISTS "tokenHash";`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_invitations" DROP COLUMN IF EXISTS "canRead";`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_invitations" DROP COLUMN IF EXISTS "canCreate";`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_invitations" DROP COLUMN IF EXISTS "canEdit";`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_invitations" DROP COLUMN IF EXISTS "canDelete";`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_members" DROP COLUMN IF EXISTS "canRead";`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_members" DROP COLUMN IF EXISTS "canCreate";`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_members" DROP COLUMN IF EXISTS "canEdit";`,
    );
    await queryRunner.query(
      `ALTER TABLE "project_members" DROP COLUMN IF EXISTS "canDelete";`,
    );
  }
}
