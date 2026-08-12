import { Pool } from 'pg';

// Docs: https://node-postgres.com/apis/pool
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  // Unexpected error on an idle client — log and let the process supervisor restart.
  // https://node-postgres.com/apis/pool#error
  console.error('Unexpected PG pool error', err);
});
