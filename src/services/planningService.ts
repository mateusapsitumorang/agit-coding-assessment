import { balancePlan, InvalidPlanInputError } from '../domain/balance';
import { PlanningRepository, PlanningRecord } from '../repositories/planningRepository';

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

const MAX_SLOTS = 31; // sanity bound: at most one calendar month of slots
const MAX_QUANTITY = 1_000_000; // "nilai di luar batas tipe data yang dipilih"

export class PlanningService {
  constructor(private readonly repo: PlanningRepository) {}

  async processPlanning(input: {
    requestCode: unknown;
    candidateToken: unknown;
    quantities: unknown;
  }): Promise<{ record: PlanningRecord; isReplay: boolean }> {
    const requestCode = this.assertString(input.requestCode, 'requestCode');
    const candidateToken = this.assertString(input.candidateToken, 'candidateToken');

    // Idempotency: repeating a RequestCode returns the existing transaction
    // instead of creating a duplicate one.
    const existing = await this.repo.findByRequestCode(requestCode);
    if (existing) {
      return { record: existing, isReplay: true };
    }

    if (!Array.isArray(input.quantities)) {
      throw new ValidationError('quantities must be an array of numbers');
    }
    if (input.quantities.length === 0) {
      throw new ValidationError('quantities must not be empty');
    }
    if (input.quantities.length > MAX_SLOTS) {
      throw new ValidationError(`quantities must not exceed ${MAX_SLOTS} slots`);
    }

    input.quantities.forEach((q, i) => {
      if (typeof q !== 'number' || !Number.isFinite(q)) {
        throw new ValidationError(`Slot ${i + 1}: must be a number`);
      }
      if (Math.abs(q) > MAX_QUANTITY) {
        throw new ValidationError(`Slot ${i + 1}: exceeds allowed range (${MAX_QUANTITY})`);
      }
    });

    let balanced;
    try {
      balanced = balancePlan(input.quantities as number[]);
    } catch (err) {
      if (err instanceof InvalidPlanInputError) {
        throw new ValidationError(err.message);
      }
      throw err;
    }

    const record = await this.repo.createWithSlots({
      requestCode,
      candidateToken,
      slots: balanced,
    });

    return { record, isReplay: false };
  }

  async getHistory(page: number, pageSize: number) {
    const limit = Math.min(Math.max(pageSize, 1), 50);
    const offset = Math.max(page - 1, 0) * limit;
    return this.repo.list(limit, offset);
  }

  async getDetail(planningId: string): Promise<PlanningRecord | null> {
    return this.repo.findById(planningId);
  }

  private assertString(value: unknown, field: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new ValidationError(`${field} is required`);
    }
    return value.trim();
  }
}
