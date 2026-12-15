import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProjectFiles1765390000000 implements MigrationInterface {
  name = 'AddProjectFiles1765390000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "project_files" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "projectId" uuid NOT NULL,
        "uploadedById" uuid NOT NULL,
        "messageId" uuid,
        "originalName" character varying(255) NOT NULL,
        "storedName" character varying(255) NOT NULL,
        "mimeType" character varying(160) NOT NULL,
        "sizeBytes" integer NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_project_files_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_project_files_project" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_project_files_uploader" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_project_files_message" FOREIGN KEY ("messageId") REFERENCES "project_messages"("id") ON DELETE SET NULL
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_project_files_project_created"
      ON "project_files" ("projectId", "createdAt");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_project_files_message"
      ON "project_files" ("messageId")
      WHERE "messageId" IS NOT NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_project_files_message";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_project_files_project_created";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "project_files";`);
  }
}
