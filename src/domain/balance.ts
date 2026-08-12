/**
 * Case 1 - Foundation: understand and balance
 *
 * Pure function. No DB, no UI, no I/O — only data in, data out.
 *
 * Algorithm (see ALGORITHM.md for full pseudocode/proof of invariants):
 *  1. Validate: every value must be a non-negative integer.
 *  2. A slot is "active" iff its original value !== 0. Inactive slots stay 0
 *     forever and never receive part of the remainder.
 *  3. total = sum of all original values (equivalently: sum of active values,
 *     since inactive slots contribute 0).
 *  4. base = floor(total / activeCount); remainder = total % activeCount.
 *  5. Every active slot starts at `base`. The `remainder` extra units are
 *     handed out one-by-one to the active slots with the largest ORIGINAL
 *     value first; ties are broken by which slot appeared earliest
 *     (smallest original index).
 *
 * This guarantees:
 *  - sum(balanced) === sum(original)                (total preserved)
 *  - inactive slots stay 0                            (rule: 0 stays 0)
 *  - max(active balanced) - min(active balanced) <= 1 (spread as evenly as
 *    possible, since only `base` and `base+1` values ever occur)
 */

export interface BalancedSlot {
  /** 1-based position, matches the order values were supplied in */
  slotOrder: number;
  original: number;
  balanced: number;
  isActive: boolean;
}

export class InvalidPlanInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPlanInputError';
  }
}

export function balancePlan(quantities: number[]): BalancedSlot[] {
  quantities.forEach((q, i) => {
    if (typeof q !== 'number' || Number.isNaN(q) || !Number.isFinite(q)) {
      throw new InvalidPlanInputError(`Slot ${i + 1}: value must be a number`);
    }
    if (!Number.isInteger(q)) {
      throw new InvalidPlanInputError(
        `Slot ${i + 1}: fractional values are not allowed (got ${q})`
      );
    }
    if (q < 0) {
      throw new InvalidPlanInputError(
        `Slot ${i + 1}: negative values are not allowed (got ${q})`
      );
    }
  });

  const n = quantities.length;
  if (n === 0) return [];

  const activeIndices = quantities
    .map((q, i) => ({ q, i }))
    .filter((x) => x.q !== 0);

  const activeCount = activeIndices.length;
  const total = quantities.reduce((sum, q) => sum + q, 0);

  const balanced = new Array<number>(n).fill(0);

  if (activeCount > 0) {
    const base = Math.floor(total / activeCount);
    const remainder = total % activeCount;

    activeIndices.forEach((x) => {
      balanced[x.i] = base;
    });

    // Largest original value first; earliest slot wins ties.
    const priority = [...activeIndices].sort((a, b) => {
      if (b.q !== a.q) return b.q - a.q;
      return a.i - b.i;
    });

    for (let k = 0; k < remainder; k++) {
      balanced[priority[k].i] += 1;
    }
  }

  return quantities.map((q, i) => ({
    slotOrder: i + 1,
    original: q,
    balanced: balanced[i],
    isActive: q !== 0,
  }));
}
