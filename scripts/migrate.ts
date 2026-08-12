import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';

// Minimal migration runner: applies 001_init.sql, and seed.sql if
// SEED=1 is set. For a real project, swap this for node-pg-migrate.
async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const initSql = fs.readFileSync(
    path.join(__dirname, '..', 'migrations', '001_init.sql'),
    'utf-8'
  );
  await pool.query(initSql);
  console.log('Schema applied.');

  if (process.env.SEED === '1') {
    const seedSql = fs.readFileSync(
      path.join(__dirname, '..', 'migrations', 'seed.sql'),
      'utf-8'
    );
    await pool.query(seedSql);
    console.log('Seed data applied.');
  }

  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
