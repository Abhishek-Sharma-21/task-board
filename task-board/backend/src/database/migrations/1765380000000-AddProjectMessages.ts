import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProjectMessages1765380000000 implements MigrationInterface {
  name = 'AddProjectMessages1765380000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "project_messages" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "projectId" uuid NOT NULL,
        "senderId" uuid NOT NULL,
        "body" text NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_project_messages_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_project_messages_project" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_project_messages_sender" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_project_messages_project_created"
      ON "project_messages" ("projectId", "createdAt");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_project_messages_project_created";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "project_messages";`);
  }
}
