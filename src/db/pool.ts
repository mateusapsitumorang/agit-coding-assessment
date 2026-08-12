import { Pool } from 'pg';


// Inisialisasi antrean koneksi (connection pool) ke PostgreSQL.
// Referensi Dokumentasi: https://node-postgres.com/apis/pool

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
 
  // Penanganan eksepsi tak terduga pada klien yang sedang dalam kondisi siaga .
  // Referensi: https://node-postgres.com/apis/pool#error

  console.error('Terjadi kesalahan tak terduga pada antrean koneksi (PG pool error):', err);
});