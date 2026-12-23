import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAiMessageMetadata1765420000000 implements MigrationInterface {
  name = 'AddAiMessageMetadata1765420000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "ai_messages"
      ADD COLUMN IF NOT EXISTS "metadata" jsonb;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "ai_messages"
      DROP COLUMN IF EXISTS "metadata";
    `);
  }
}
