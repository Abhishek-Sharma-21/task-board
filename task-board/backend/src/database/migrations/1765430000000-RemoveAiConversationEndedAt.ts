import type { MigrationInterface, QueryRunner } from 'typeorm';

export class RemoveAiConversationEndedAt1765430000000
  implements MigrationInterface
{
  name = 'RemoveAiConversationEndedAt1765430000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_conversations_user_ended";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_conversations_active_last_active";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_conversations_ended_cleanup";`,
    );
    await queryRunner.query(
      `ALTER TABLE "ai_conversations" DROP COLUMN IF EXISTS "endedAt";`,
    );
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_conversations_created_at"
      ON "ai_conversations" ("createdAt");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_conversations_created_at";`,
    );
    await queryRunner.query(`
      ALTER TABLE "ai_conversations"
      ADD COLUMN IF NOT EXISTS "endedAt" TIMESTAMP;
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_conversations_user_ended"
      ON "ai_conversations" ("userId", "endedAt")
      WHERE "endedAt" IS NOT NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_conversations_active_last_active"
      ON "ai_conversations" ("lastActiveAt")
      WHERE "endedAt" IS NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_conversations_ended_cleanup"
      ON "ai_conversations" ("endedAt")
      WHERE "endedAt" IS NOT NULL;
    `);
  }
}
