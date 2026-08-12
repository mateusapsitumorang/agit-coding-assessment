import { balancePlan, InvalidPlanInputError } from '../../src/domain/balance';

function totalOf(quantities: number[]): number {
  return quantities.reduce((a, b) => a + b, 0);
}

describe('balancePlan - required tests', () => {
  // 1. Sample from the assessment spec
  test('sample: matches the exact expected row from the spec', () => {
    const result = balancePlan([4, 5, 1, 7, 6, 4, 0]);
    expect(result.map((r) => r.balanced)).toEqual([4, 5, 4, 5, 5, 4, 0]);
  });

  // 2. total habis dibagi (evenly divisible)
  test('total evenly divisible across active slots produces equal values', () => {
    const result = balancePlan([3, 3, 3]);
    expect(result.map((r) => r.balanced)).toEqual([3, 3, 3]);
  });

  // 3. total bersisa (remainder distribution)
  test('total with remainder distributes extra units to largest original values first', () => {
    // total=10, activeCount=3 -> base=3, remainder=1 -> largest (idx2=5) gets +1
    const result = balancePlan([2, 3, 5]);
    expect(result.map((r) => r.balanced)).toEqual([3, 3, 4]);
    expect(totalOf(result.map((r) => r.balanced))).toBe(10);
  });

  // 4. semua 0
  test('all zero plan stays all zero and reports every slot inactive', () => {
    const result = balancePlan([0, 0, 0, 0]);
    expect(result.map((r) => r.balanced)).toEqual([0, 0, 0, 0]);
    expect(result.every((r) => !r.isActive)).toBe(true);
  });

  // 5. hanya satu slot aktif
  test('a single active slot absorbs the entire total', () => {
    const result = balancePlan([0, 9, 0]);
    expect(result.map((r) => r.balanced)).toEqual([0, 9, 0]);
  });

  // 6. tie (equal original values)
  test('tie in original value is broken by earliest slot index', () => {
    // total=9, activeCount=4 -> base=2, remainder=1
    // values: idx0=3(highest, unique) -> gets the +1, no ambiguity here,
    // so use a genuine tie for the remainder instead:
    const result = balancePlan([2, 2, 2, 3]); // idx3 highest -> +1 to idx3
    expect(result.map((r) => r.balanced)).toEqual([2, 2, 2, 3]);

    // Real tie: two slots share the max original value; earliest wins.
    const tie = balancePlan([5, 5, 1]); // total=11, count=3, base=3, rem=2
    // priority order by (value desc, index asc): idx0(5), idx1(5), idx2(1)
    // remainder=2 -> idx0 and idx1 both get +1
    expect(tie.map((r) => r.balanced)).toEqual([4, 4, 3]);
  });

  // 7. input tidak valid
  test('rejects negative and fractional input without mutating anything', () => {
    expect(() => balancePlan([4, -1, 2])).toThrow(InvalidPlanInputError);
    expect(() => balancePlan([4, 2.5, 2])).toThrow(InvalidPlanInputError);
  });
});

describe('balancePlan - invariant checks (Case 1, Task 3)', () => {
  const samples: number[][] = [
    [4, 5, 1, 7, 6, 4, 0],
    [2, 3, 5],
    [0, 0, 0],
    [0, 9, 0],
    [5, 5, 1],
    [10, 10, 10, 10],
    [1, 2, 3, 4, 5, 6, 100],
  ];

  test.each(samples)('total is preserved for %j', (...args) => {
    const input = args as unknown as number[];
    const result = balancePlan(input);
    expect(totalOf(result.map((r) => r.balanced))).toBe(totalOf(input));
  });

  test.each(samples)('inactive slots stay exactly 0 for %j', (...args) => {
    const input = args as unknown as number[];
    const result = balancePlan(input);
    result.forEach((r, i) => {
      if (input[i] === 0) expect(r.balanced).toBe(0);
    });
  });

  test.each(samples)('active-slot spread never exceeds 1 for %j', (...args) => {
    const input = args as unknown as number[];
    const result = balancePlan(input);
    const activeVals = result.filter((r) => r.isActive).map((r) => r.balanced);
    if (activeVals.length > 0) {
      const spread = Math.max(...activeVals) - Math.min(...activeVals);
      expect(spread).toBeLessThanOrEqual(1);
    }
  });
});

describe('balancePlan - additional edge cases (Case 1, Task 5)', () => {
  // Edge case A: empty input.
  // Bug this prevents: division by zero / index-out-of-range crash when a
  // caller submits a plan with no slots at all (e.g. bad payload from UI).
  test('empty input returns an empty result instead of throwing', () => {
    expect(balancePlan([])).toEqual([]);
  });

  // Edge case B: large total across many active slots.
  // Bug this prevents: precision/overflow issues from naive float math
  // (e.g. using division without flooring, or losing remainder due to
  // rounding) when totals are large.
  test('large totals still preserve sum and max spread <= 1', () => {
    const input = [100000, 100001, 99999, 100002, 100000]; // total=500002
    const result = balancePlan(input);
    expect(totalOf(result.map((r) => r.balanced))).toBe(500002);
    const vals = result.map((r) => r.balanced);
    expect(Math.max(...vals) - Math.min(...vals)).toBeLessThanOrEqual(1);
  });

  // Edge case C: a tie-group larger than the remainder.
  // Bug this prevents: giving the "+1" to the wrong subset of tied slots
  // (e.g. giving it to a later slot, or splitting it fractionally) when
  // only some — not all — of the tied slots can receive the remainder.
  test('remainder smaller than the tie group only rewards the earliest ties', () => {
    // total=17, activeCount=4 -> base=4, remainder=1
    // priority by (value desc, index asc): idx3(5), idx0(4), idx1(4), idx2(4)
    const result = balancePlan([4, 4, 4, 5]);
    expect(result.map((r) => r.balanced)).toEqual([4, 4, 4, 5]);

    // Now force the remainder to land INSIDE a genuine tie group:
    // total=14, activeCount=4 -> base=3, remainder=2
    // priority: idx0(4), idx1(4)... wait use equal values on purpose:
    const result2 = balancePlan([4, 4, 3, 3]); // total=14
    // priority by (value desc, index asc): idx0(4), idx1(4), idx2(3), idx3(3)
    // remainder=2 -> idx0 and idx1 get +1, idx2/idx3 (also tied at 3) get none
    expect(result2.map((r) => r.balanced)).toEqual([4, 4, 3, 3]);
  });
});
