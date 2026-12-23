import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAiConversationsAndMessages1765410000000 implements MigrationInterface {
  name = 'AddAiConversationsAndMessages1765410000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_conversations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "title" character varying(150),
        "threadId" character varying(64) NOT NULL,
        "lastActiveAt" TIMESTAMP NOT NULL DEFAULT now(),
        "endedAt" TIMESTAMP,
        "organizationId" uuid,
        "projectId" uuid,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ai_conversations_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_ai_conversations_threadId" UNIQUE ("threadId"),
        CONSTRAINT "FK_ai_conversations_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_ai_conversations_organization" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_ai_conversations_project" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE SET NULL
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_conversations_user_last_active"
      ON "ai_conversations" ("userId", "lastActiveAt");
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

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ai_messages_role_enum') THEN
          CREATE TYPE "ai_messages_role_enum" AS ENUM ('USER', 'ASSISTANT');
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_messages" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "conversationId" uuid NOT NULL,
        "role" "ai_messages_role_enum" NOT NULL,
        "content" text NOT NULL,
        "isVisible" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ai_messages_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_ai_messages_conversation" FOREIGN KEY ("conversationId") REFERENCES "ai_conversations"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_messages_conversation_created"
      ON "ai_messages" ("conversationId", "createdAt", "id");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_messages_conversation_created";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_messages";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "ai_messages_role_enum";`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_conversations_ended_cleanup";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_conversations_active_last_active";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_conversations_user_ended";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_conversations_user_last_active";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_conversations";`);
  }
}
