import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPerformanceIndexes1765370000000 implements MigrationInterface {
  name = 'AddPerformanceIndexes1765370000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_tasks_board_col_pos"
      ON "tasks" ("boardId", "boardColumnId", "position");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_tasks_parent"
      ON "tasks" ("parentTaskId")
      WHERE "parentTaskId" IS NOT NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_task_assignees_task"
      ON "task_assignees" ("taskId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_task_assignees_user"
      ON "task_assignees" ("userId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_task_label_assignments_task"
      ON "task_label_assignments" ("taskId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_task_dependencies_task"
      ON "task_dependencies" ("taskId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_boards_project_pos"
      ON "boards" ("projectId", "position");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_board_columns_board_pos"
      ON "board_columns" ("boardId", "position");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_project_members_user_project"
      ON "project_members" ("userId", "projectId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_org_members_user_org"
      ON "organization_members" ("userId", "organizationId");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_org_members_user_org";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_project_members_user_project";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_board_columns_board_pos";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_boards_project_pos";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_task_dependencies_task";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_task_label_assignments_task";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_task_assignees_user";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_task_assignees_task";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_tasks_parent";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_tasks_board_col_pos";`);
  }
}
