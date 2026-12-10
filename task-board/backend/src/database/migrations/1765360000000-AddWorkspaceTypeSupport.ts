import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddWorkspaceTypeSupport1765360000000 implements MigrationInterface {
  name = 'AddWorkspaceTypeSupport1765360000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'organizations_workspacetype_enum') THEN
          CREATE TYPE "organizations_workspacetype_enum" AS ENUM ('PERSONAL', 'ORGANIZATION');
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "organizations"
      ADD COLUMN IF NOT EXISTS "workspaceType" "organizations_workspacetype_enum" NOT NULL DEFAULT 'ORGANIZATION';
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_unique_personal_workspace_per_owner"
      ON "organizations" ("ownerId")
      WHERE "workspaceType" = 'PERSONAL';
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "project_invitations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "projectId" uuid NOT NULL,
        "invitedEmail" character varying(255) NOT NULL,
        "invitedUserId" uuid,
        "invitedById" uuid NOT NULL,
        "role" "project_members_role_enum" NOT NULL DEFAULT 'Member',
        "status" "organization_invitations_status_enum" NOT NULL DEFAULT 'Pending',
        "expiresAt" TIMESTAMP NOT NULL,
        "respondedAt" TIMESTAMP,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_project_invitations_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_project_invitations_project" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_project_invitations_invited_user" FOREIGN KEY ("invitedUserId") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_project_invitations_invited_by" FOREIGN KEY ("invitedById") REFERENCES "users"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_project_invitations_project_email"
      ON "project_invitations" ("projectId", "invitedEmail");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_project_invitations_project_email";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "project_invitations";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_unique_personal_workspace_per_owner";`);
    await queryRunner.query(`ALTER TABLE "organizations" DROP COLUMN IF EXISTS "workspaceType";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "organizations_workspacetype_enum";`);
  }
}
