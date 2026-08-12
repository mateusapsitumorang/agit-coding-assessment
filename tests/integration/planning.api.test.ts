import { newDb, DataType } from 'pg-mem';
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { createApp } from '../../src/app';

// pg-mem: in-memory Postgres-compatible engine so this test needs no real
// database server. Docs: https://github.com/oguimbal/pg-mem
// This proves the API + persistence flow (validation -> balance -> atomic
// save -> idempotent replay -> history -> detail) without any network I/O.
describe('Planning API (integration)', () => {
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    const db = newDb({ autoCreateForeignKeyIndices: true });

    // gen_random_uuid() comes from pgcrypto in real Postgres; pg-mem exposes
    // the same function through its pgcrypto plugin.
    db.registerExtension('pgcrypto', (schema) => {
      schema.registerFunction({
        name: 'gen_random_uuid',
        returns: DataType.uuid,
        implementation: () => require('crypto').randomUUID(),
        impure: true,
      });
    });

    const migration = fs.readFileSync(
      path.join(__dirname, '..', '..', 'migrations', '001_init.sql'),
      'utf-8'
    );
    db.public.none(migration);

    const { Pool } = db.adapters.createPg();
    const pool = new Pool();
    app = createApp(pool);
  });

  test('processing a new planning validates, balances, and persists atomically', async () => {
    const res = await request(app)
      .post('/api/plannings')
      .send({
        requestCode: 'REQ-INTEGRATION-1',
        candidateToken: 'VEH-CANDIDATE_CODE',
        quantities: [4, 5, 1, 7, 6, 4, 0],
      });

    expect(res.status).toBe(201);
    expect(res.body.replay).toBe(false);
    expect(res.body.data.slots.map((s: any) => s.balanced)).toEqual([4, 5, 4, 5, 5, 4, 0]);
    expect(res.body.data.totalOriginal).toBe(27);
    expect(res.body.data.totalBalanced).toBe(27);
  });

  test('repeating the same RequestCode does not create a duplicate transaction', async () => {
    const first = await request(app)
      .post('/api/plannings')
      .send({
        requestCode: 'REQ-INTEGRATION-2',
        candidateToken: 'VEH-CANDIDATE_CODE',
        quantities: [2, 2, 2, 3],
      });
    expect(first.status).toBe(201);

    const replay = await request(app)
      .post('/api/plannings')
      .send({
        requestCode: 'REQ-INTEGRATION-2',
        candidateToken: 'VEH-CANDIDATE_CODE',
        quantities: [999], // ignored: existing transaction is returned as-is
      });
    expect(replay.status).toBe(200);
    expect(replay.body.replay).toBe(true);
    expect(replay.body.data.planningId).toBe(first.body.data.planningId);

    const history = await request(app).get('/api/plannings?page=1&pageSize=50');
    const matches = history.body.data.filter((p: any) => p.requestCode === 'REQ-INTEGRATION-2');
    expect(matches.length).toBe(1); // no duplicate row
  });

  test('invalid input returns 400 and does not persist partial data', async () => {
    const res = await request(app)
      .post('/api/plannings')
      .send({
        requestCode: 'REQ-INTEGRATION-3',
        candidateToken: 'VEH-CANDIDATE_CODE',
        quantities: [4, -1, 2],
      });
    expect(res.status).toBe(400);

    const detail = await request(app).get('/api/plannings');
    const found = detail.body.data.find((p: any) => p.requestCode === 'REQ-INTEGRATION-3');
    expect(found).toBeUndefined();
  });

  test('detail endpoint returns 404 for unknown planning id', async () => {
    const res = await request(app).get('/api/plannings/00000000-0000-0000-0000-000000000000');
    expect(res.status).toBe(404);
  });
});
