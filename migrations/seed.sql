-- seed.sql
-- Case 3 / Task 2: seed data.
-- CandidateToken used throughout: VEH-CANDIDATE_CODE (replace with your own
-- code, e.g. VEH-JD2026, before submitting).
--
-- Covers: normal case, all-zero, single active slot, tie, remainder,
-- large values, plus (rows 9-10) two INTENTIONALLY invalid rows so the
-- Task 5 anomaly query in queries.sql has something real to find.

-- 1. Normal case (matches the worked example from the assessment spec)
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-CANDIDATE_CODE-P001', 'VEH-CANDIDATE_CODE', 'COMPLETED')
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

-- 2. All zero (nothing operates this week)
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-CANDIDATE_CODE-P002', 'VEH-CANDIDATE_CODE', 'COMPLETED')
  RETURNING planning_id
), r AS (
  INSERT INTO planning_run (planning_id, run_number)
  SELECT planning_id, 1 FROM p RETURNING run_id
)
INSERT INTO planning_slot (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
SELECT r.run_id, v.slot_order, v.slot_name, 0, 0, false
FROM r, (VALUES (1,'Senin'),(2,'Selasa'),(3,'Rabu'),(4,'Kamis')) AS v(slot_order, slot_name);

-- 3. Single active slot
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-CANDIDATE_CODE-P003', 'VEH-CANDIDATE_CODE', 'COMPLETED')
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

-- 4. Tie (two slots share the highest original value)
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-CANDIDATE_CODE-P004', 'VEH-CANDIDATE_CODE', 'COMPLETED')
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

-- 5. Remainder (total not evenly divisible)
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-CANDIDATE_CODE-P005', 'VEH-CANDIDATE_CODE', 'COMPLETED')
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

-- 6. Large values
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-CANDIDATE_CODE-P006', 'VEH-CANDIDATE_CODE', 'COMPLETED')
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

-- 7. Normal variant (7-day week, different distribution)
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-CANDIDATE_CODE-P007', 'VEH-CANDIDATE_CODE', 'COMPLETED')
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

-- 8. Normal variant (shorter plan)
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-CANDIDATE_CODE-P008', 'VEH-CANDIDATE_CODE', 'COMPLETED')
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

-- 9. ANOMALY (intentional): inactive slot has BalancedQuantity > 0.
-- Used to exercise the anomaly-detection query in queries.sql (Task 5).
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-CANDIDATE_CODE-P009', 'VEH-CANDIDATE_CODE', 'COMPLETED')
  RETURNING planning_id
), r AS (
  INSERT INTO planning_run (planning_id, run_number)
  SELECT planning_id, 1 FROM p RETURNING run_id
)
INSERT INTO planning_slot (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
SELECT r.run_id, v.slot_order, v.slot_name, v.original_quantity, v.balanced_quantity, v.is_active
FROM r, (VALUES
  (1, 'Senin', 6, 3, true),
  (2, 'Selasa', 0, 3, false), -- ANOMALY: inactive but balanced > 0
  (3, 'Rabu', 0, 0, false)
) AS v(slot_order, slot_name, original_quantity, balanced_quantity, is_active);

-- 10. ANOMALY (intentional): original total != balanced total.
WITH p AS (
  INSERT INTO planning (request_code, candidate_token, status)
  VALUES ('VEH-CANDIDATE_CODE-P010', 'VEH-CANDIDATE_CODE', 'COMPLETED')
  RETURNING planning_id
), r AS (
  INSERT INTO planning_run (planning_id, run_number)
  SELECT planning_id, 1 FROM p RETURNING run_id
)
INSERT INTO planning_slot (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
SELECT r.run_id, v.slot_order, v.slot_name, v.original_quantity, v.balanced_quantity, v.is_active
FROM r, (VALUES
  (1, 'Senin', 5, 5, true),
  (2, 'Selasa', 5, 4, true) -- ANOMALY: total drifted from 10 to 9
) AS v(slot_order, slot_name, original_quantity, balanced_quantity, is_active);
