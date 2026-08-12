import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import 'dotenv/config';

async function main() {
  // Inisialisasi koneksi pool ke PostgreSQL menggunakan URI dari environment variable.
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  
  // Membaca berkas definisi skema (DDL) secara sinkron (synchronous) dari direktori sistem.
  const initSql = fs.readFileSync(
    path.join(__dirname, '..', 'migrations', '001_init.sql'),
    'utf-8'
  );
  
  // Mengeksekusi skema untuk memastikan tabel dan konstrain (constraints) telah terbentuk.
  await pool.query(initSql);
  console.log('Skema basis data (001_init.sql) berhasil diterapkan.');

  // Pemeriksaan kondisional untuk instruksi pemuatan data awal (Seeding - Case 3 / Task 2).
  if (process.env.SEED === '1') {
    const seedSql = fs.readFileSync(
      path.join(__dirname, '..', 'migrations', 'seed.sql'),
      'utf-8'
    );
    await pool.query(seedSql);
    console.log('Data awal (seed.sql) berhasil dimuat ke dalam basis data.');
  }

  // Menutup antrean koneksi (pool) secara aman (graceful shutdown) untuk mencegah memory leak.
  await pool.end();
}

// Eksekusi fungsi utama beserta penanganan eksepsi global (global error handling).
main().catch((err) => {
  console.error('Terjadi kesalahan fatal saat mengeksekusi migrasi:', err);
  // Menghentikan proses (exit) dengan kode 1 sebagai penanda kegagalan sistem.
  process.exit(1);
});