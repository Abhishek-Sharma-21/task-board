import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddChatMessageEditDelete1765400000000 implements MigrationInterface {
  name = 'AddChatMessageEditDelete1765400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "project_messages"
      ADD COLUMN IF NOT EXISTS "editedAt" TIMESTAMP,
      ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "project_messages"
      DROP COLUMN IF EXISTS "editedAt",
      DROP COLUMN IF EXISTS "deletedAt";
    `);
  }
}
