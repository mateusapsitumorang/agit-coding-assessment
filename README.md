# VEH — Production Planning Balancer (Full-stack)

Candidate token used throughout seed data / README: `VEH-CANDIDATE_CODE`
**Ganti ini dengan token asli kamu di semua tempat** (seed.sql, .env, dsb)
sebelum submit — cari-ganti string `CANDIDATE_CODE`.

## Stack
- Node.js 20 + TypeScript 5
- Express 4 (REST API)
- PostgreSQL 16 (`pg` / node-postgres driver, raw SQL — no ORM)
- Jest + Supertest for tests (unit tests run against the pure function
  directly; integration tests run the real Express app against an
  in-memory Postgres-compatible engine, `pg-mem`, using the *actual*
  `migrations/001_init.sql` file — no separate "test schema")
- Plain HTML/CSS/JS for the minimal UI (no build step required)

## How to run

### 1. Database (only needed for real `npm run dev` / `npm start`, not for tests)
```bash
createdb veh_planning
psql veh_planning -f migrations/001_init.sql
psql veh_planning -f migrations/seed.sql   # optional but recommended
export DATABASE_URL=postgres://<user>:<pass>@localhost:5432/veh_planning
```

### 2. App
```bash
npm install
npm run dev        # http://localhost:3000, minimal UI served from /public
# or:
npm run build && npm start
```

### 3. Tests (no database required — pg-mem is used)
```bash
npm test                 # everything: unit + integration
npm run test:unit        # Case 1 pure-function tests only
npm run test:integration # Case 2 API + persistence flow
```

### 4. SQL analysis (Case 3)
```bash
psql veh_planning -f migrations/queries.sql
```
All ten Case 3 query tasks live in that one file, numbered by comment.

## API
| Method | Path              | Behavior                                            |
|--------|-------------------|------------------------------------------------------|
| POST   | `/api/plannings`  | Validate → balance → save atomically. Repeating a `requestCode` returns the existing record (200) instead of creating a duplicate (201 on first submit). |
| GET    | `/api/plannings`  | Paginated history, newest first (`?page=&pageSize=`) |
| GET    | `/api/plannings/:id` | Detail: input, output, totals, status, timestamp |

## Data model
`planning` (header) → `planning_run` (one row per algorithm execution) →
`planning_slot` (per-slot detail for a given run). A run layer was added on
top of the minimum schema in the spec so that "latest processing version"
(Case 3, Task 8) is a real, queryable concept instead of an implicit
assumption — every read path (history, detail, all Case 3 queries) resolves
`DISTINCT ON (planning_id) ... ORDER BY run_number DESC` to always show the
latest run. Today the app only ever creates run #1 per planning (plannings
aren't re-processed in the current UI/API), but the schema doesn't have to
change if that requirement shows up later.

## Assumptions
- "0 tetap 0" applies to the *original* value only; the balancer never
  flips a slot's active/inactive status.
- Tie-break for the balancing remainder: highest original value first,
  earliest slot index wins ties (per spec wording).
- Negative and fractional inputs are rejected outright rather than
  clamped/rounded, so bad input is visible instead of silently "fixed".
- `quantities` is capped at 31 slots and values at 1,000,000 as a sane
  upper bound ("nilai di luar batas tipe data yang dipilih") — adjust
  `MAX_SLOTS` / `MAX_QUANTITY` in `planningService.ts` if the real
  requirement differs.
- `RequestCode` uniqueness is enforced at the database level (`UNIQUE`
  constraint), not just in application code, so a race between two
  identical concurrent requests still can't create two rows.
- Case 3's "duplicate RequestCode" anomaly check is defensive (the schema
  already makes duplicates impossible going forward) — it exists for
  legacy/migrated data that might predate the constraint.

## Trade-offs
- **Raw SQL over an ORM**: more verbose, but keeps every query in
  `queries.sql` runnable independently for Case 3, and avoids hiding the
  transaction/constraint logic the assessment is explicitly testing.
- **No frontend framework**: a single static HTML/JS file is enough to
  demonstrate loading/empty/success/error states and the end-to-end flow;
  a SPA framework would add build tooling without adding assessment value
  for a "minimal UI" requirement.
- **`pg-mem` for integration tests**: avoids requiring a live Postgres
  instance just to run `npm test`, at the cost of pg-mem not supporting
  100% of Postgres syntax (e.g. it can't run `seed.sql`'s writable-CTE
  chains — those were verified by hand against real PostgreSQL 16
  instead, see below). The migration file itself (`001_init.sql`) is
  100% compatible and is the exact file used by both the test suite and
  a real deployment — no forked "test schema".
- **One run per planning today**: the API never re-processes an existing
  planning, so `planning_run` currently only ever has `run_number = 1`.
  This is intentionally over-built relative to Case 2's minimum
  requirement in order to satisfy Case 3 / Task 8 without a schema
  migration later.

## What was verified, and how
- `ALGORITHM.md` — pseudocode + invariant proof for Case 1 / Task 1.
- `tests/domain/balance.test.ts` — 31 tests: the 7 required scenarios, 3
  additional edge cases (empty input, large totals, remainder landing
  inside a tie group larger than itself) each with the bug they guard
  against documented inline, plus generic invariant checks (total
  preserved / inactive stays 0 / spread ≤ 1) run across many samples.
- `tests/integration/planning.api.test.ts` — 4 tests proving the full
  API + persistence flow: create & balance, idempotent RequestCode
  replay (no duplicate row), invalid input leaves no partial data, 404
  on unknown id. Runs the real `001_init.sql` schema.
- `migrations/seed.sql` and `migrations/queries.sql` were both executed
  against a real local PostgreSQL 16 instance during development (not
  just eyeballed) to confirm every one of the 10 seed rows and all 8
  Case 3 queries (Tasks 3–8, plus the Task 7 transaction script and
  Task 9/10 write-ups) produce the expected results — including that the
  two intentionally-broken seed rows are exactly the two rows the
  anomaly query (Task 5) flags.

## Not yet done / would do next with more time
- Auth/authorization on the API (none is implemented; assessment scope
  didn't call for it).
- Rate limiting on `POST /api/plannings`.
- A real migration runner (currently: run the two `.sql` files by hand)
  — `node-pg-migrate` or similar would be the next step for a
  longer-lived project.
