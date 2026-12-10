import { AppDataSource } from './data-source.js';

async function clearAllData() {
  await AppDataSource.initialize();
  try {
    const rawUrl = String(
      (AppDataSource.options as { url?: string }).url ?? '',
    );
    const sanitizedTarget = rawUrl.replace(/\/\/([^:]+):([^@]+)@/, '//$1:***@');

    const rows = (await AppDataSource.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'migrations' ORDER BY tablename`,
    )) as Array<{ tablename: string }>;

    if (rows.length === 0) {
      console.log(`No application tables found to truncate in ${sanitizedTarget}.`);
      return;
    }

    const quotedTables = rows
      .map((r) => `"${r.tablename.replace(/"/g, '""')}"`)
      .join(', ');

    await AppDataSource.query(
      `TRUNCATE TABLE ${quotedTables} RESTART IDENTITY CASCADE`,
    );

    console.log(
      `Cleared ${rows.length} tables in ${sanitizedTarget}: ${rows.map((r) => r.tablename).join(', ')}`,
    );
  } finally {
    await AppDataSource.destroy();
  }
}

clearAllData().catch((err) => {
  console.error('Failed to wipe database data:', err);
  process.exit(1);
});
