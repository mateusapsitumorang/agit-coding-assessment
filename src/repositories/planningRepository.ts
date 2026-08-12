import { Pool, PoolClient } from 'pg';
import { BalancedSlot } from '../domain/balance';


//  Representasi entitas data terpadu (Aggregate Root) untuk hasil kalkulasi 'Planning'.
//  Antarmuka ini bertindak sebagai kontrak balikan (return type) dari repositori 
//  menuju lapisan layanan (Service Layer) maupun pengontrol (Controller).
 
export interface PlanningRecord {
  planningId: string;
  requestCode: string;
  candidateToken: string;
  createdAt: string;
  status: string;
  slots: BalancedSlot[];
  totalOriginal: number;
  totalBalanced: number;
}


//  Kelas Repositori untuk entitas Planning.
//  Mengelola seluruh interaksi operasional dengan basis data PostgreSQL, 
//  termasuk abstraksi transaksi dan rekonstruksi data (hydration).

export class PlanningRepository {
  constructor(private readonly pool: Pool) {}

  
  //  Case 2: Pengecekan Idempotensi (Idempotency Check).
  //  @param requestCode Pengidentifikasi unik dari klien (client-side).
  //  @returns Objek PlanningRecord apabila ditemukan, atau null jika belum ada.

  async findByRequestCode(requestCode: string): Promise<PlanningRecord | null> {
    const planningRes = await this.pool.query(
      `SELECT planning_id, request_code, candidate_token, created_at, status
       FROM planning WHERE request_code = $1`,
      [requestCode]
    );
    if (planningRes.rowCount === 0) return null;
    return this.hydrate(planningRes.rows[0]);
  }

  
  //  Mengambil detail spesifik dari sebuah transaksi berdasarkan identitas internal (Primary Key).
  //  @param planningId Pengidentifikasi unik internal (UUID) dari tabel planning.
  
  async findById(planningId: string): Promise<PlanningRecord | null> {
    const planningRes = await this.pool.query(
      `SELECT planning_id, request_code, candidate_token, created_at, status
       FROM planning WHERE planning_id = $1`,
      [planningId]
    );
    if (planningRes.rowCount === 0) return null;
    return this.hydrate(planningRes.rows[0]);
  }

  
  //  Mengambil daftar riwayat (history) transaksi dengan dukungan paginasi.
  //  Urutan data (sorting) dikonfigurasi secara menurun (descending) berdasarkan waktu pembuatan.
   
  //  @param limit Batas maksimal data yang dikembalikan.
  //  @param offset Titik awal pengambilan data untuk keperluan paginasi.
   
  async list(limit: number, offset: number): Promise<{ items: PlanningRecord[]; total: number }> {
    const countRes = await this.pool.query(`SELECT COUNT(*)::int AS count FROM planning`);
    const listRes = await this.pool.query(
      `SELECT planning_id, request_code, candidate_token, created_at, status
       FROM planning ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    // Merekonstruksi seluruh baris data secara asinkron (parallel hydration)
    const items = await Promise.all(listRes.rows.map((row) => this.hydrate(row)));
    return { items, total: countRes.rows[0].count };
  }

 
  //  Case 2 / Case 3 Task 7: Penyimpanan Atomik (Atomic Save).
  //  Referensi Dokumentasi: https://node-postgres.com/features/transactions
  
  async createWithSlots(params: {
    requestCode: string;
    candidateToken: string;
    slots: BalancedSlot[];
  }): Promise<PlanningRecord> {
    const client: PoolClient = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const planningRes = await client.query(
        `INSERT INTO planning (request_code, candidate_token, status)
         VALUES ($1, $2, 'COMPLETED')
         RETURNING planning_id, request_code, candidate_token, created_at, status`,
        [params.requestCode, params.candidateToken]
      );
      const planningId = planningRes.rows[0].planning_id;

      const runRes = await client.query(
        `INSERT INTO planning_run (planning_id, run_number)
         VALUES ($1, 1)
         RETURNING run_id`,
        [planningId]
      );
      const runId = runRes.rows[0].run_id;

      for (const slot of params.slots) {
        await client.query(
          `INSERT INTO planning_slot
             (run_id, slot_order, slot_name, original_quantity, balanced_quantity, is_active)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [runId, slot.slotOrder, `Slot ${slot.slotOrder}`, slot.original, slot.balanced, slot.isActive]
        );
      }

      await client.query('COMMIT');
      return this.hydrate(planningRes.rows[0], runId, params.slots);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      // Membebaskan koneksi kembali ke dalam antrean (pool) tanpa memutus siklus aplikasi
      client.release();
    }
  }

 
  //  Metode utilitas internal (helper) untuk merekonstruksi (hydrate) raw data 
  //  dari basis data menjadi objek domain (PlanningRecord) yang utuh.

  private async hydrate(
    planningRow: any,
    knownRunId?: string,
    knownSlots?: BalancedSlot[]
  ): Promise<PlanningRecord> {
    let slots: BalancedSlot[];
    if (knownSlots) {
      slots = knownSlots;
    } else {
      // Case 3 / Task 8: Resolusi Versi Mutakhir (Latest Run).
      // Untuk mencegah ambiguitas historis, sistem secara mutlak hanya memuat 
      // dan menyajikan detail slot dari iterasi kalkulasi (run) yang paling baru.
      const runRes = await this.pool.query(
        `SELECT run_id FROM planning_run
         WHERE planning_id = $1
         ORDER BY run_number DESC LIMIT 1`,
        [planningRow.planning_id]
      );
      
      if (runRes.rowCount === 0) {
        slots = [];
      } else {
        const slotRes = await this.pool.query(
          `SELECT slot_order, original_quantity, balanced_quantity, is_active
           FROM planning_slot WHERE run_id = $1 ORDER BY slot_order ASC`,
          [runRes.rows[0].run_id]
        );
        slots = slotRes.rows.map((r) => ({
          slotOrder: r.slot_order,
          original: r.original_quantity,
          balanced: r.balanced_quantity,
          isActive: r.is_active,
        }));
      }
    }

    // Kalkulasi dinamis total kuantitas awal dan akhir untuk keperluan pelaporan detail
    const totalOriginal = slots.reduce((s, x) => s + x.original, 0);
    const totalBalanced = slots.reduce((s, x) => s + x.balanced, 0);

    return {
      planningId: planningRow.planning_id,
      requestCode: planningRow.request_code,
      candidateToken: planningRow.candidate_token,
      createdAt: planningRow.created_at,
      status: planningRow.status,
      slots,
      totalOriginal,
      totalBalanced,
    };
  }
}