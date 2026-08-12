-- queries.sql
-- Case 3 — run against the schema in 001_init.sql after loading seed.sql.
-- Always resolves "the latest run" per planning (Task 8), so history/detail
-- style queries naturally stay correct even if a planning is reprocessed.

-- =====================================================================
-- TASK 3: Total validation query
-- PlanningId, OriginalTotal, BalancedTotal, IsTotalValid
-- =====================================================================
WITH latest_run AS (
  SELECT DISTINCT ON (planning_id) planning_id, run_id
  FROM planning_run
  ORDER BY planning_id, run_number DESC
)
SELECT
  p.planning_id                                   AS "PlanningId",
  COALESCE(SUM(s.original_quantity), 0)           AS "OriginalTotal",
  COALESCE(SUM(s.balanced_quantity), 0)           AS "BalancedTotal",
  COALESCE(SUM(s.original_quantity), 0) = COALESCE(SUM(s.balanced_quantity), 0)
                                                    AS "IsTotalValid"
FROM planning p
JOIN latest_run lr ON lr.planning_id = p.planning_id
LEFT JOIN planning_slot s ON s.run_id = lr.run_id
GROUP BY p.planning_id
ORDER BY p.planning_id;


-- =====================================================================
-- TASK 4: History query
-- RequestCode, CreatedAt, active slot count, OriginalTotal, BalancedTotal, Status
-- =====================================================================
WITH latest_run AS (
  SELECT DISTINCT ON (planning_id) planning_id, run_id
  FROM planning_run
  ORDER BY planning_id, run_number DESC
)
SELECT
  p.request_code                                   AS "RequestCode",
  p.created_at                                      AS "CreatedAt",
  COUNT(s.*) FILTER (WHERE s.is_active)             AS "ActiveSlotCount",
  COALESCE(SUM(s.original_quantity), 0)             AS "OriginalTotal",
  COALESCE(SUM(s.balanced_quantity), 0)             AS "BalancedTotal",
  p.status                                          AS "Status"
FROM planning p
JOIN latest_run lr ON lr.planning_id = p.planning_id
LEFT JOIN planning_slot s ON s.run_id = lr.run_id
GROUP BY p.planning_id, p.request_code, p.created_at, p.status
ORDER BY p.created_at DESC;


-- =====================================================================
-- TASK 5: Anomaly query
-- Finds: inactive slot with BalancedQuantity > 0, total mismatch,
-- incomplete slot detail (a run/planning with zero slots), and duplicate
-- RequestCode (defensive — the UNIQUE constraint on planning.request_code
-- already prevents this at insert time; kept here for legacy/migrated
-- data that may predate the constraint).
-- =====================================================================
WITH latest_run AS (
  SELECT DISTINCT ON (planning_id) planning_id, run_id
  FROM planning_run
  ORDER BY planning_id, run_number DESC
),
totals AS (
  SELECT
    p.planning_id, p.request_code, lr.run_id,
    COALESCE(SUM(s.original_quantity), 0) AS original_total,
    COALESCE(SUM(s.balanced_quantity), 0) AS balanced_total,
    COUNT(s.*) AS slot_count,
    BOOL_OR(NOT s.is_active AND s.balanced_quantity > 0) AS has_inactive_with_balance
  FROM planning p
  JOIN latest_run lr ON lr.planning_id = p.planning_id
  LEFT JOIN planning_slot s ON s.run_id = lr.run_id
  GROUP BY p.planning_id, p.request_code, lr.run_id
),
duplicate_request_codes AS (
  SELECT request_code
  FROM planning
  GROUP BY request_code
  HAVING COUNT(*) > 1
)
SELECT
  t.planning_id                                   AS "PlanningId",
  t.request_code                                  AS "RequestCode",
  t.has_inactive_with_balance                     AS "InactiveSlotHasBalance",
  (t.original_total <> t.balanced_total)          AS "TotalMismatch",
  (t.slot_count = 0)                              AS "MissingSlotDetail",
  (t.request_code IN (SELECT request_code FROM duplicate_request_codes))
                                                    AS "DuplicateRequestCode"
FROM totals t
WHERE t.has_inactive_with_balance
   OR t.original_total <> t.balanced_total
   OR t.slot_count = 0
   OR t.request_code IN (SELECT request_code FROM duplicate_request_codes)
ORDER BY t.request_code;


-- =====================================================================
-- TASK 6: Largest adjustments
-- Top 3 slots by absolute change; ties broken by smaller SlotOrder.
-- =====================================================================
WITH latest_run AS (
  SELECT DISTINCT ON (planning_id) planning_id, run_id
  FROM planning_run
  ORDER BY planning_id, run_number DESC
)
SELECT
  p.request_code                                   AS "RequestCode",
  s.slot_order                                      AS "SlotOrder",
  s.original_quantity                               AS "OriginalQuantity",
  s.balanced_quantity                               AS "BalancedQuantity",
  ABS(s.balanced_quantity - s.original_quantity)     AS "AbsoluteChange"
FROM planning_slot s
JOIN latest_run lr ON lr.run_id = s.run_id
JOIN planning p ON p.planning_id = lr.planning_id
ORDER BY ABS(s.balanced_quantity - s.original_quantity) DESC, s.slot_order ASC
LIMIT 3;


-- =====================================================================
-- TASK 7: Atomic save (transaction script)
-- Mirrors PlanningRepository.createWithSlots() in src/repositories.
-- If ANY insert fails, the whole transaction rolls back — no partial data.
-- Ref: https://www.postgresql.org/docs/current/tutorial-transactions.html
-- =====================================================================
-- BEGIN;
--
-- INSERT INTO planning (request_code, candidate_token, status)
-- VALUES ('VEH-CANDIDATE_CODE-P011', 'VEH-CANDIDATE_CODE', 'COMPLETED')
-- RETURNING planning_id;                      -- capture as :planning_id
--
-- INSERT INTO planning_run (planning_id, run_number)
-- VALUES (:planning_id, 1)
-- RETURNING run_id;                           -- capture as :run_id
--
-- INSERT INTO planning_slot
--   (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
-- VALUES
--   (:run_id, 1, 'Senin', 4, 4, true),
--   (:run_id, 2, 'Selasa', 5, 5, true);
--   -- ... one row per slot ...
--
-- -- If any statement above raises an error (constraint violation, etc.)
-- -- the driver/application catches it and issues ROLLBACK instead of
-- -- COMMIT, so planning/planning_run/planning_slot never end up
-- -- partially populated for this RequestCode.
--
-- COMMIT;


-- =====================================================================
-- TASK 8: Latest processing version
-- Only the most recent run per Planning (used by every query above via
-- the `latest_run` CTE). Shown standalone here for clarity.
-- =====================================================================
SELECT DISTINCT ON (planning_id)
  planning_id AS "PlanningId",
  run_id      AS "LatestRunId",
  run_number  AS "LatestRunNumber",
  created_at  AS "RunCreatedAt"
FROM planning_run
ORDER BY planning_id, run_number DESC;


-- =====================================================================
-- TASK 9: Index proposal
-- =====================================================================
-- Already created in 001_init.sql:
--   idx_planning_created_at  ON planning (created_at DESC)
--     Benefit: "list history ordered by newest" (Task 4 / Case 2 history
--     endpoint) becomes an index scan instead of a full sort of the table.
--     Write cost: one extra btree entry maintained per INSERT on
--     `planning`; negligible since plannings are created far less often
--     than they are read/listed.
--
--   idx_planning_status ON planning (status)
--     Benefit: speeds up dashboards/filters like "show me all FAILED
--     plannings". Write cost: small — status changes rarely per row.
--
--   (implicit) unique index backing uq_planning_request_code
--     Benefit: O(log n) lookup for the idempotency check in
--     PlanningService (findByRequestCode) instead of a sequential scan —
--     this runs on every single write, so it matters most.
--     Write cost: already paid for by the UNIQUE constraint itself.
--
-- Deliberately NOT indexed: planning_slot.slot_name — never filtered or
-- sorted by, so an index there would only add write overhead with no
-- read benefit.


-- =====================================================================
-- TASK 10: Safe migration (wide -> detail-per-row)
-- =====================================================================
-- Scenario: a legacy table stored one column per slot, e.g.
--   legacy_planning(id, request_code, day1, day2, day3, day4, day5, day6, day7)
--
-- Plan:
--  1. Snapshot/validate the source: for every legacy row, compute and
--     store expected_total = day1+...+day7 BEFORE touching anything, e.g.
--       CREATE TABLE migration_checksum AS
--       SELECT id, (day1+day2+day3+day4+day5+day6+day7) AS expected_total
--       FROM legacy_planning;
--  2. Create the new tables (planning / planning_run / planning_slot) — as
--     in 001_init.sql — alongside the legacy table (no destructive DDL yet).
--  3. Backfill inside a single transaction per legacy row (or batched,
--     e.g. 500 rows per transaction, to avoid one giant lock):
--       INSERT INTO planning (request_code, candidate_token, status)
--       SELECT request_code, 'LEGACY-IMPORT', 'COMPLETED' FROM legacy_planning ...
--       INSERT INTO planning_run (planning_id, run_number) ...
--       INSERT INTO planning_slot (run_id, slot_order, slot_name,
--                                   original_quantity, balanced_quantity, is_active)
--       SELECT run_id, 1, 'day1', day1, day1, day1 <> 0 FROM ... UNION ALL
--       SELECT run_id, 2, 'day2', day2, day2, day2 <> 0 FROM ... -- etc.
--  4. Post-migration validation: re-run the Task 3 total-validation query
--     against the NEW tables and compare against migration_checksum from
--     step 1 — every planning_id must satisfy
--       SUM(planning_slot.original_quantity) = migration_checksum.expected_total
--     Any mismatch blocks the cutover.
--  5. Only after validation passes: point the application at the new
--     tables (feature flag / deploy), keep legacy_planning as a read-only
--     archive for a rollback window, then drop it once confidence is high.
--  6. Throughout, request_code uniqueness from the legacy system must be
--     verified BEFORE insert (step 1) since the new schema enforces it
--     with a UNIQUE constraint — any pre-existing duplicates need a
--     manual resolution decision before the migration can proceed.
