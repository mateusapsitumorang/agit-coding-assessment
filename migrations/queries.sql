-- queries.sql
-- Case 3 — Skrip dieksekusi setelah skema pada 001_init.sql dan data pada seed.sql berhasil dimuat.
-- Kueri di bawah ini menggunakan konsep Common Table Expression (CTE) 'latest_run'
-- untuk selalu mengambil "run terbaru" dari setiap iterasi planning (Task 8). 
-- Sehingga, apabila terdapat planning yang diproses ulang, kueri history/detail akan tetap konsisten.
-- =====================================================================
-- TASK 3: Validasi total quantity
-- Menampilkan PlanningId, OriginalTotal, BalancedTotal, serta status validitas total (IsTotalValid).
-- =====================================================================
WITH latest_run AS (
  SELECT DISTINCT ON (planning_id) planning_id,
    run_id
  FROM planning_run
  ORDER BY planning_id,
    run_number DESC
)
SELECT p.planning_id AS "PlanningId",
  COALESCE(SUM(s.original_quantity), 0) AS "OriginalTotal",
  COALESCE(SUM(s.balanced_quantity), 0) AS "BalancedTotal",
  COALESCE(SUM(s.original_quantity), 0) = COALESCE(SUM(s.balanced_quantity), 0) AS "IsTotalValid"
FROM planning p
  JOIN latest_run lr ON lr.planning_id = p.planning_id
  LEFT JOIN planning_slot s ON s.run_id = lr.run_id
GROUP BY p.planning_id
ORDER BY p.planning_id;
-- =====================================================================
-- TASK 4: Kueri histori planning
-- Menampilkan RequestCode, CreatedAt, jumlah slot aktif, OriginalTotal, BalancedTotal, dan Status.
-- =====================================================================
WITH latest_run AS (
  SELECT DISTINCT ON (planning_id) planning_id,
    run_id
  FROM planning_run
  ORDER BY planning_id,
    run_number DESC
)
SELECT p.request_code AS "RequestCode",
  p.created_at AS "CreatedAt",
  COUNT(s.*) FILTER (
    WHERE s.is_active
  ) AS "ActiveSlotCount",
  COALESCE(SUM(s.original_quantity), 0) AS "OriginalTotal",
  COALESCE(SUM(s.balanced_quantity), 0) AS "BalancedTotal",
  p.status AS "Status"
FROM planning p
  JOIN latest_run lr ON lr.planning_id = p.planning_id
  LEFT JOIN planning_slot s ON s.run_id = lr.run_id
GROUP BY p.planning_id,
  p.request_code,
  p.created_at,
  p.status
ORDER BY p.created_at DESC;
-- =====================================================================
-- TASK 5: Kueri deteksi anomali
-- Kueri ini mendeteksi kondisi berikut: 
-- 1. Terdapat slot nonaktif yang memiliki balanced_quantity > 0.
-- 2. Nilai original_total tidak sesuai dengan balanced_total.
-- 3. Planning tidak memiliki detail slot (data slot kosong).
-- 4. Duplikasi pada RequestCode (Secara sistematis dicegah oleh constraint UNIQUE saat insert, 
--    namun disertakan di sini sebagai validasi tambahan terhadap potensi legacy data).
-- =====================================================================
WITH latest_run AS (
  SELECT DISTINCT ON (planning_id) planning_id,
    run_id
  FROM planning_run
  ORDER BY planning_id,
    run_number DESC
),
totals AS (
  SELECT p.planning_id,
    p.request_code,
    lr.run_id,
    COALESCE(SUM(s.original_quantity), 0) AS original_total,
    COALESCE(SUM(s.balanced_quantity), 0) AS balanced_total,
    COUNT(s.*) AS slot_count,
    BOOL_OR(
      NOT s.is_active
      AND s.balanced_quantity > 0
    ) AS has_inactive_with_balance
  FROM planning p
    JOIN latest_run lr ON lr.planning_id = p.planning_id
    LEFT JOIN planning_slot s ON s.run_id = lr.run_id
  GROUP BY p.planning_id,
    p.request_code,
    lr.run_id
),
duplicate_request_codes AS (
  SELECT request_code
  FROM planning
  GROUP BY request_code
  HAVING COUNT(*) > 1
)
SELECT t.planning_id AS "PlanningId",
  t.request_code AS "RequestCode",
  t.has_inactive_with_balance AS "InactiveSlotHasBalance",
  (t.original_total <> t.balanced_total) AS "TotalMismatch",
  (t.slot_count = 0) AS "MissingSlotDetail",
  (
    t.request_code IN (
      SELECT request_code
      FROM duplicate_request_codes
    )
  ) AS "DuplicateRequestCode"
FROM totals t
WHERE t.has_inactive_with_balance
  OR t.original_total <> t.balanced_total
  OR t.slot_count = 0
  OR t.request_code IN (
    SELECT request_code
    FROM duplicate_request_codes
  )
ORDER BY t.request_code;
-- =====================================================================
-- TASK 6: Penyesuaian absolut terbesar (Largest adjustments)
-- Mengambil 3 slot dengan tingkat perubahan absolut tertinggi antara nilai awal dan hasil akhir. 
-- Jika terdapat persamaan nilai, pengurutan dilakukan berdasarkan SlotOrder secara *ascending*.
-- =====================================================================
WITH latest_run AS (
  SELECT DISTINCT ON (planning_id) planning_id,
    run_id
  FROM planning_run
  ORDER BY planning_id,
    run_number DESC
)
SELECT p.request_code AS "RequestCode",
  s.slot_order AS "SlotOrder",
  s.original_quantity AS "OriginalQuantity",
  s.balanced_quantity AS "BalancedQuantity",
  ABS(s.balanced_quantity - s.original_quantity) AS "AbsoluteChange"
FROM planning_slot s
  JOIN latest_run lr ON lr.run_id = s.run_id
  JOIN planning p ON p.planning_id = lr.planning_id
ORDER BY ABS(s.balanced_quantity - s.original_quantity) DESC,
  s.slot_order ASC
LIMIT 3;
-- =====================================================================
-- TASK 7: Skrip Atomic Save
-- Skrip ini merepresentasikan proses penyimpanan relasional dalam satu transaksi.
-- Jika salah satu kueri *insert* gagal (misal: terdapat pelanggaran constraint), 
-- keseluruhan transaksi akan di-*rollback* untuk mencegah terbentuknya data parsial.
-- Referensi: https://www.postgresql.org/docs/current/tutorial-transactions.html
-- =====================================================================
-- BEGIN;
--
-- INSERT INTO planning (request_code, candidate_token, status)
-- VALUES ('VEH-CANDIDATE_CODE-P011', 'VEH-CANDIDATE_CODE', 'COMPLETED')
-- RETURNING planning_id;                      -- ditampung ke dalam variabel :planning_id
--
-- INSERT INTO planning_run (planning_id, run_number)
-- VALUES (:planning_id, 1)
-- RETURNING run_id;                           -- ditampung ke dalam variabel :run_id
--
-- INSERT INTO planning_slot
--   (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
-- VALUES
--   (:run_id, 1, 'Senin', 4, 4, true),
--   (:run_id, 2, 'Selasa', 5, 5, true);
--   -- ... proses berlanjut untuk seluruh entitas slot ...
--
-- -- Apabila terjadi galat (error) pada pernyataan SQL di atas, lapisan aplikasi/driver
-- -- akan menangkap eksepsi tersebut dan menjalankan perintah ROLLBACK alih-alih COMMIT, 
-- -- sehingga integritas relasional antara entitas tabel tetap terjaga.
--
-- COMMIT;
-- =====================================================================
-- TASK 8: Versi pemrosesan terbaru (Latest processing version)
-- Kueri ini digunakan untuk mengambil data spesifik *run* paling mutakhir dari setiap Planning. 
-- Logika ini diintegrasikan pada seluruh kueri sebelumnya melalui CTE `latest_run`.
-- Ditampilkan secara independen di sini untuk memperjelas implementasinya.
-- =====================================================================
SELECT DISTINCT ON (planning_id) planning_id AS "PlanningId",
  run_id AS "LatestRunId",
  run_number AS "LatestRunNumber",
  created_at AS "RunCreatedAt"
FROM planning_run
ORDER BY planning_id,
  run_number DESC;
-- =====================================================================
-- TASK 9: Usulan Index (Index Proposal)
-- =====================================================================
-- Index di bawah ini telah diterapkan pada DDL di 001_init.sql:
--   idx_planning_created_at  ON planning (created_at DESC)
--     Manfaat: Saat memuat list history dengan pengurutan data terbaru (Case 2), 
--     sistem akan menggunakan pemindaian index (index scan) ketimbang pemindaian memori penuh (full table scan). 
--     Biaya Tulis (Write cost): Menambah overhead minimal berupa pembuatan 1 entri B-Tree setiap kali perintah INSERT dijalankan. Beban ini tergolong rendah mengingat rasio read/write sistem yang berfokus pada pembacaan history.
--
--   idx_planning_status ON planning (status)
--     Manfaat: Mempercepat proses pemfilteran data (misal: "Tampilkan riwayat dengan status FAILED"). 
--     Biaya Tulis: Sangat minim dikarenakan frekuensi pembaruan nilai status (update) tergolong jarang per baris datanya.
--
--   (implisit) unique index pada uq_planning_request_code
--     Manfaat: Aplikasi membutuhkan pengecekan idempotensi (mencari data berdasar RequestCode) sebelum proses penyimpanan. 
--     Implementasi unique constraint secara otomatis menyediakan B-Tree index dengan kompleksitas O(log n). 
--     Ini krusial dikarenakan prosedur ini dieksekusi pada setiap inisialisasi penyimpanan (write operation).
--
-- Catatan tambahan: Kolom planning_slot.slot_name sengaja tidak diberikan indeks. 
-- Sistem tidak memiliki kebutuhan bisnis untuk memfilter atau mengurutkan data melalui nama hari, 
-- sehingga pengadaan indeks pada tabel tersebut hanya akan menambah biaya komputasi tulis (write overhead) tanpa meningkatkan performa pembacaan.
-- =====================================================================
-- TASK 10: Rencana Migrasi Aman (Wide-table ke Detail-per-row)
-- =====================================================================
-- Skenario: Asumsikan data pada sistem usang (legacy) disimpan dalam struktur horizontal per kolom:
--   legacy_planning(id, request_code, day1, day2, day3, day4, day5, day6, day7)
--
-- Strategi Migrasi:
--  1. Pembuatan Snapshot/Validasi Awal: Untuk setiap baris legacy, lakukan komputasi expected_total
--     (penjumlahan day1 hingga day7) dan simpan dalam bentuk checksum sebelum merubah struktur apapun. 
--     Contoh:
--       CREATE TABLE migration_checksum AS
--       SELECT id, (day1+day2+day3+day4+day5+day6+day7) AS expected_total
--       FROM legacy_planning;
--
--  2. Pengadaan Tabel Baru: Eksekusi DDL dari 001_init.sql untuk membuat tabel relasional (planning, planning_run, planning_slot) 
--     yang bersandingan dengan tabel legacy. Jangan menerapkan modifikasi destruktif pada tabel asal.
--
--  3. Proses Backfill: Pindahkan data menggunakan teknik translasi dalam satu wadah transaksi (atau dibatasi/batched 
--     untuk menghindari table-lock berlebih). Contoh translasi:
--       INSERT INTO planning (request_code, candidate_token, status)
--       SELECT request_code, 'LEGACY-IMPORT', 'COMPLETED' FROM legacy_planning ...
--       
--       INSERT INTO planning_run (planning_id, run_number) ...
--       
--       INSERT INTO planning_slot (run_id, slot_order, slot_name,
--                                   original_quantity, balanced_quantity, is_active)
--       SELECT run_id, 1, 'day1', day1, day1, day1 <> 0 FROM ... UNION ALL
--       SELECT run_id, 2, 'day2', day2, day2, day2 <> 0 FROM ... -- (dilanjutkan hingga day7)
--
--  4. Validasi Pasca Migrasi: Eksekusi kembali kueri validasi (seperti Task 3) ke dalam struktur tabel yang baru. 
--     Bandingkan hasil 'BalancedTotal' dengan entitas pada 'migration_checksum'.
--     Validasi absolut: SUM(planning_slot.original_quantity) = migration_checksum.expected_total.
--     Apabila terdapat disparitas (ketidaksesuaian), proses cut-over menuju database baru harus dibatalkan/diperiksa.
--
--  5. Rilis Terkontrol: Setelah tahap validasi berhasil 100%, sistem dapat diarahkan ke tabel baru 
--     (menggunakan sistem feature-flag). Tabel legacy dapat dipertahankan sementara sebagai cadangan 
--     (read-only archive) sebagai prosedur mitigasi sebelum dilakukan terminasi struktur permanen (drop).
--
--  6. Resolusi Duplikasi: Aturan validasi utama mensyaratkan request_code yang bersifat unik (UNIQUE constraint). 
--     Sebelum proses (1) dimulai, tim harus memastikan tidak terdapat data ganda pada tabel asal (legacy_planning), 
--     karena kegagalan validasi duplikasi akan memberhentikan keseluruhan proses migrasi (fatal error).