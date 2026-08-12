import { Pool, PoolClient } from 'pg';
import { BalancedSlot } from '../domain/balance';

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

export class PlanningRepository {
  constructor(private readonly pool: Pool) {}

  /** Case 2: repeat RequestCode must not create a duplicate transaction. */
  async findByRequestCode(requestCode: string): Promise<PlanningRecord | null> {
    const planningRes = await this.pool.query(
      `SELECT planning_id, request_code, candidate_token, created_at, status
       FROM planning WHERE request_code = $1`,
      [requestCode]
    );
    if (planningRes.rowCount === 0) return null;
    return this.hydrate(planningRes.rows[0]);
  }

  async findById(planningId: string): Promise<PlanningRecord | null> {
    const planningRes = await this.pool.query(
      `SELECT planning_id, request_code, candidate_token, created_at, status
       FROM planning WHERE planning_id = $1`,
      [planningId]
    );
    if (planningRes.rowCount === 0) return null;
    return this.hydrate(planningRes.rows[0]);
  }

  async list(limit: number, offset: number): Promise<{ items: PlanningRecord[]; total: number }> {
    const countRes = await this.pool.query(`SELECT COUNT(*)::int AS count FROM planning`);
    const listRes = await this.pool.query(
      `SELECT planning_id, request_code, candidate_token, created_at, status
       FROM planning ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    const items = await Promise.all(listRes.rows.map((row) => this.hydrate(row)));
    return { items, total: countRes.rows[0].count };
  }

  /**
   * Case 2 / Case 3 Task 7: atomic save. Header + all slot detail rows are
   * written inside a single transaction; if any insert fails, everything is
   * rolled back and no partial data is left behind.
   * Ref: https://node-postgres.com/features/transactions
   */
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
      client.release();
    }
  }

  private async hydrate(
    planningRow: any,
    knownRunId?: string,
    knownSlots?: BalancedSlot[]
  ): Promise<PlanningRecord> {
    let slots: BalancedSlot[];
    if (knownSlots) {
      slots = knownSlots;
    } else {
      // Case 3 / Task 8: only the latest run's slots are ever surfaced.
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
