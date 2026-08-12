import { newDb, DataType } from 'pg-mem';
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { createApp } from '../../src/app';

// Pakai database in-memory supaya integration test tidak perlu menjalankan
// PostgreSQL server secara langsung.
describe('Planning API (integration)', () => {
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    const db = newDb({ autoCreateForeignKeyIndices: true });

    // Di PostgreSQL fungsi ini biasanya disediakan oleh pgcrypto.
    // Di pg-mem perlu didaftarkan sendiri agar migration bisa dijalankan.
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
    expect(res.body.data.slots.map((s: any) => s.balanced)).toEqual([
      4, 5, 4, 5, 5, 4, 0,
    ]);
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

    // RequestCode yang sama seharusnya mengembalikan data yang sudah ada,
    // bukan membuat planning baru.
    const replay = await request(app)
      .post('/api/plannings')
      .send({
        requestCode: 'REQ-INTEGRATION-2',
        candidateToken: 'VEH-CANDIDATE_CODE',
        quantities: [999],
      });

    expect(replay.status).toBe(200);
    expect(replay.body.replay).toBe(true);
    expect(replay.body.data.planningId).toBe(first.body.data.planningId);

    // Pastikan hanya ada satu data dengan RequestCode tersebut.
    const history = await request(app).get('/api/plannings?page=1&pageSize=50');
    const matches = history.body.data.filter(
      (p: any) => p.requestCode === 'REQ-INTEGRATION-2'
    );

    expect(matches.length).toBe(1);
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

    // Karena input tidak valid, planning tidak boleh tersimpan ke database.
    const detail = await request(app).get('/api/plannings');
    const found = detail.body.data.find(
      (p: any) => p.requestCode === 'REQ-INTEGRATION-3'
    );

    expect(found).toBeUndefined();
  });

  test('detail endpoint returns 404 for unknown planning id', async () => {
    const res = await request(app).get(
      '/api/plannings/00000000-0000-0000-0000-000000000000'
    );

    expect(res.status).toBe(404);
  });
});