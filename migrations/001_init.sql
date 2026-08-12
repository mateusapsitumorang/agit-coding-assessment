-- 001_init.sql
-- Case 3 / Task 1: Schema and constraints
-- Referensi: https://www.postgresql.org/docs/current/sql-createtable.html
-- Referensi: https://www.postgresql.org/docs/current/ddl-constraints.html

-- Ekstensi yang dibutuhkan untuk menggunakan fungsi gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto; 

-- Tabel utama untuk menyimpan setiap planning yang diajukan dan diproses.
CREATE TABLE IF NOT EXISTS planning (
  planning_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_code     VARCHAR(64) NOT NULL,
  candidate_token  VARCHAR(64) NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  status           VARCHAR(16) NOT NULL DEFAULT 'COMPLETED',
  CONSTRAINT uq_planning_request_code UNIQUE (request_code),
  CONSTRAINT chk_planning_status CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED'))
);

-- Case 3 / Task 8: 
-- Tabel ini merepresentasikan satu eksekusi (run) dari algoritma balancing.
-- Memproses ulang planning yang sama akan membuat 'run' baru tanpa menimpa 
-- histori slot sebelumnya, sehingga riwayat kalkulasi tetap dapat ditelusuri.
CREATE TABLE IF NOT EXISTS planning_run (
  run_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  planning_id  UUID NOT NULL REFERENCES planning(planning_id) ON DELETE CASCADE,
  run_number   INTEGER NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_planning_run_number UNIQUE (planning_id, run_number),
  CONSTRAINT chk_run_number_positive CHECK (run_number > 0)
);

-- Menyimpan detail slot untuk masing-masing eksekusi (run).
CREATE TABLE IF NOT EXISTS planning_slot (
  planning_slot_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id             UUID NOT NULL REFERENCES planning_run(run_id) ON DELETE CASCADE,
  slot_order         INTEGER NOT NULL,
  slot_name          VARCHAR(32) NOT NULL,
  original_quantity  INTEGER NOT NULL,
  balanced_quantity  INTEGER NOT NULL,
  is_active          BOOLEAN NOT NULL,
  CONSTRAINT uq_run_slot_order UNIQUE (run_id, slot_order),
  CONSTRAINT chk_original_nonnegative CHECK (original_quantity >= 0),
  CONSTRAINT chk_balanced_nonnegative CHECK (balanced_quantity >= 0)
);

-- Case 3 / Task 9: 
-- Pembuatan index untuk optimasi pencarian yang umum digunakan oleh aplikasi.
-- Catatan: Kolom request_code tidak membutuhkan index manual tambahan karena 
-- constraint UNIQUE secara otomatis membuat index btree pada PostgreSQL.
CREATE INDEX IF NOT EXISTS idx_planning_created_at ON planning (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_planning_status ON planning (status);