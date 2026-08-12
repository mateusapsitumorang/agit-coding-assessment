-- seed.sql
-- Case 3 / Task 2: Insert Seed Data
-- Catatan: CandidateToken yang digunakan di sini adalah VEH-MATEUSAS. 
-- Harap sesuaikan dengan kode kandidat Anda sebelum mengirimkan repositori.
--
-- Data ini mencakup berbagai skenario yang dipersyaratkan: kasus normal, seluruhnya nol,
-- satu slot aktif, tie, terdapat sisa nilai (remainder), dan nilai batas tinggi (large values).
-- Baris 9 dan 10 dirancang invalid secara sengaja (anomali) agar kueri pada Task 5 dapat divalidasi.

-- 1. Normal case (Skenario standar sesuai contoh spesifikasi kebutuhan)
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-MATEUSAS-P001', 'VEH-MATEUSAS', 'COMPLETED')
  RETURNING planning_id
), r AS (
  INSERT INTO planning_run (planning_id, run_number)
  SELECT planning_id, 1 FROM p RETURNING run_id
)
INSERT INTO planning_slot (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
SELECT r.run_id, v.slot_order, v.slot_name, v.original_quantity, v.balanced_quantity, v.is_active
FROM r, (VALUES
  (1, 'Senin', 4, 4, true),
  (2, 'Selasa', 5, 5, true),
  (3, 'Rabu', 1, 4, true),
  (4, 'Kamis', 7, 5, true),
  (5, 'Jumat', 6, 5, true),
  (6, 'Sabtu', 4, 4, true),
  (7, 'Minggu', 0, 0, false)
) AS v(slot_order, slot_name, original_quantity, balanced_quantity, is_active);

-- 2. All zero (Skenario tanpa operasi kerja atau kuantitas bernilai nol pada semua slot)
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-MATEUSAS-P002', 'VEH-MATEUSAS', 'COMPLETED')
  RETURNING planning_id
), r AS (
  INSERT INTO planning_run (planning_id, run_number)
  SELECT planning_id, 1 FROM p RETURNING run_id
)
INSERT INTO planning_slot (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
SELECT r.run_id, v.slot_order, v.slot_name, 0, 0, false
FROM r, (VALUES (1,'Senin'),(2,'Selasa'),(3,'Rabu'),(4,'Kamis')) AS v(slot_order, slot_name);

-- 3. Single active slot (Skenario dengan hanya satu slot yang beroperasi)
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-MATEUSAS-P003', 'VEH-MATEUSAS', 'COMPLETED')
  RETURNING planning_id
), r AS (
  INSERT INTO planning_run (planning_id, run_number)
  SELECT planning_id, 1 FROM p RETURNING run_id
)
INSERT INTO planning_slot (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
SELECT r.run_id, v.slot_order, v.slot_name, v.original_quantity, v.balanced_quantity, v.is_active
FROM r, (VALUES
  (1, 'Senin', 0, 0, false),
  (2, 'Selasa', 9, 9, true),
  (3, 'Rabu', 0, 0, false)
) AS v(slot_order, slot_name, original_quantity, balanced_quantity, is_active);

-- 4. Tie (Skenario di mana terdapat prioritas kemunculan karena nilai tertinggi yang sama)
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-MATEUSAS-P004', 'VEH-MATEUSAS', 'COMPLETED')
  RETURNING planning_id
), r AS (
  INSERT INTO planning_run (planning_id, run_number)
  SELECT planning_id, 1 FROM p RETURNING run_id
)
INSERT INTO planning_slot (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
SELECT r.run_id, v.slot_order, v.slot_name, v.original_quantity, v.balanced_quantity, v.is_active
FROM r, (VALUES
  (1, 'Senin', 5, 4, true),
  (2, 'Selasa', 5, 4, true),
  (3, 'Rabu', 1, 3, true)
) AS v(slot_order, slot_name, original_quantity, balanced_quantity, is_active);

-- 5. Remainder (Skenario total nilai yang tidak habis dibagi rata / bersisa)
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-MATEUSAS-P005', 'VEH-MATEUSAS', 'COMPLETED')
  RETURNING planning_id
), r AS (
  INSERT INTO planning_run (planning_id, run_number)
  SELECT planning_id, 1 FROM p RETURNING run_id
)
INSERT INTO planning_slot (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
SELECT r.run_id, v.slot_order, v.slot_name, v.original_quantity, v.balanced_quantity, v.is_active
FROM r, (VALUES
  (1, 'Senin', 2, 3, true),
  (2, 'Selasa', 3, 3, true),
  (3, 'Rabu', 5, 4, true)
) AS v(slot_order, slot_name, original_quantity, balanced_quantity, is_active);

-- 6. Large values (Skenario validasi penanganan nilai besar)
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-MATEUSAS-P006', 'VEH-MATEUSAS', 'COMPLETED')
  RETURNING planning_id
), r AS (
  INSERT INTO planning_run (planning_id, run_number)
  SELECT planning_id, 1 FROM p RETURNING run_id
)
INSERT INTO planning_slot (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
SELECT r.run_id, v.slot_order, v.slot_name, v.original_quantity, v.balanced_quantity, v.is_active
FROM r, (VALUES
  (1, 'Senin', 100000, 100000, true),
  (2, 'Selasa', 100001, 100000, true),
  (3, 'Rabu', 99999, 100001, true),
  (4, 'Kamis', 100002, 100001, true),
  (5, 'Jumat', 100000, 100000, true)
) AS v(slot_order, slot_name, original_quantity, balanced_quantity, is_active);

-- 7. Normal variant (Skenario periode 7 hari dengan distribusi berbeda)
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-MATEUSAS-P007', 'VEH-MATEUSAS', 'COMPLETED')
  RETURNING planning_id
), r AS (
  INSERT INTO planning_run (planning_id, run_number)
  SELECT planning_id, 1 FROM p RETURNING run_id
)
INSERT INTO planning_slot (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
SELECT r.run_id, v.slot_order, v.slot_name, v.original_quantity, v.balanced_quantity, v.is_active
FROM r, (VALUES
  (1, 'Senin', 10, 9, true),
  (2, 'Selasa', 8, 9, true),
  (3, 'Rabu', 9, 9, true),
  (4, 'Kamis', 9, 9, true),
  (5, 'Jumat', 9, 9, true),
  (6, 'Sabtu', 9, 9, true),
  (7, 'Minggu', 0, 0, false)
) AS v(slot_order, slot_name, original_quantity, balanced_quantity, is_active);

-- 8. Normal variant (Skenario durasi pendek)
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-MATEUSAS-P008', 'VEH-MATEUSAS', 'COMPLETED')
  RETURNING planning_id
), r AS (
  INSERT INTO planning_run (planning_id, run_number)
  SELECT planning_id, 1 FROM p RETURNING run_id
)
INSERT INTO planning_slot (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
SELECT r.run_id, v.slot_order, v.slot_name, v.original_quantity, v.balanced_quantity, v.is_active
FROM r, (VALUES
  (1, 'Senin', 6, 5, true),
  (2, 'Selasa', 4, 5, true)
) AS v(slot_order, slot_name, original_quantity, balanced_quantity, is_active);

-- 9. ANOMALY (Disengaja): Slot berstatus nonaktif (false) namun memiliki BalancedQuantity > 0.
-- Data ini akan terdeteksi oleh kueri anomali pada Task 5 (queries.sql).
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-MATEUSAS-P009', 'VEH-MATEUSAS', 'COMPLETED')
  RETURNING planning_id
), r AS (
  INSERT INTO planning_run (planning_id, run_number)
  SELECT planning_id, 1 FROM p RETURNING run_id
)
INSERT INTO planning_slot (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
SELECT r.run_id, v.slot_order, v.slot_name, v.original_quantity, v.balanced_quantity, v.is_active
FROM r, (VALUES
  (1, 'Senin', 6, 3, true),
  (2, 'Selasa', 0, 3, false), -- ANOMALY: status inactive namun balance > 0
  (3, 'Rabu', 0, 0, false)
) AS v(slot_order, slot_name, original_quantity, balanced_quantity, is_active);

-- 10. ANOMALY (Disengaja): Total kuantitas awal tidak sama dengan total hasil (tidak seimbang).
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-MATEUSAS-P010', 'VEH-MATEUSAS', 'COMPLETED')
  RETURNING planning_id
), r AS (
  INSERT INTO planning_run (planning_id, run_number)
  SELECT planning_id, 1 FROM p RETURNING run_id
)
INSERT INTO planning_slot (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
SELECT r.run_id, v.slot_order, v.slot_name, v.original_quantity, v.balanced_quantity, v.is_active
FROM r, (VALUES
  (1, 'Senin', 5, 5, true),
  (2, 'Selasa', 5, 4, true) -- ANOMALY: terjadi perubahan total dari 10 menjadi 9
) AS v(slot_order, slot_name, original_quantity, balanced_quantity, is_active);