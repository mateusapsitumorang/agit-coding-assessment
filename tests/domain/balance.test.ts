import { balancePlan, InvalidPlanInputError } from '../../src/domain/balance';

function totalOf(quantities: number[]): number {
  return quantities.reduce((a, b) => a + b, 0);
}

describe('balancePlan - required tests', () => {
  // Contoh yang diberikan di soal
  test('sample: matches the exact expected row from the spec', () => {
    const result = balancePlan([4, 5, 1, 7, 6, 4, 0]);
    expect(result.map((r) => r.balanced)).toEqual([4, 5, 4, 5, 5, 4, 0]);
  });

  // Kalau totalnya bisa dibagi rata, semua slot aktif harus mendapat nilai yang sama
  test('total evenly divisible across active slots produces equal values', () => {
    const result = balancePlan([3, 3, 3]);
    expect(result.map((r) => r.balanced)).toEqual([3, 3, 3]);
  });

  // Kalau ada sisa, sisa tersebut diberikan ke slot dengan nilai awal terbesar
  test('total with remainder distributes extra units to largest original values first', () => {
    // total = 10, ada 3 slot aktif
    // base = 3 dan sisa = 1, jadi slot dengan nilai awal terbesar mendapat +1
    const result = balancePlan([2, 3, 5]);
    expect(result.map((r) => r.balanced)).toEqual([3, 3, 4]);
    expect(totalOf(result.map((r) => r.balanced))).toBe(10);
  });

  // Tidak ada slot aktif, jadi semuanya tetap 0
  test('all zero plan stays all zero and reports every slot inactive', () => {
    const result = balancePlan([0, 0, 0, 0]);
    expect(result.map((r) => r.balanced)).toEqual([0, 0, 0, 0]);
    expect(result.every((r) => !r.isActive)).toBe(true);
  });

  // Kalau hanya ada satu slot aktif, seluruh total masuk ke slot tersebut
  test('a single active slot absorbs the entire total', () => {
    const result = balancePlan([0, 9, 0]);
    expect(result.map((r) => r.balanced)).toEqual([0, 9, 0]);
  });

  // Kalau nilai awalnya sama, slot dengan index lebih kecil diprioritaskan
  test('tie in original value is broken by earliest slot index', () => {
    // idx3 punya nilai paling besar, jadi dia mendapat prioritas untuk sisa
    const result = balancePlan([2, 2, 2, 3]);
    expect(result.map((r) => r.balanced)).toEqual([2, 2, 2, 3]);

    // Di sini idx0 dan idx1 punya nilai awal yang sama-sama paling besar.
    // Karena sisanya 2, keduanya mendapat tambahan +1.
    const tie = balancePlan([5, 5, 1]);
    expect(tie.map((r) => r.balanced)).toEqual([4, 4, 3]);
  });

  // Input negatif dan angka pecahan tidak diperbolehkan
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

  // Jumlah sebelum dan sesudah balancing harus tetap sama
  test.each(samples)('total is preserved for %j', (...args) => {
    const input = args as unknown as number[];
    const result = balancePlan(input);
    expect(totalOf(result.map((r) => r.balanced))).toBe(totalOf(input));
  });

  // Slot yang dari awal tidak aktif tidak boleh tiba-tiba mendapat nilai
  test.each(samples)('inactive slots stay exactly 0 for %j', (...args) => {
    const input = args as unknown as number[];
    const result = balancePlan(input);
    result.forEach((r, i) => {
      if (input[i] === 0) expect(r.balanced).toBe(0);
    });
  });

  // Setelah dibagi rata, selisih antar slot aktif maksimal 1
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
  // Input kosong sebaiknya langsung menghasilkan array kosong.
  // Ini juga mencegah error kalau data dari UI ternyata tidak memiliki slot.
  test('empty input returns an empty result instead of throwing', () => {
    expect(balancePlan([])).toEqual([]);
  });

  // Coba dengan angka yang cukup besar untuk memastikan perhitungan
  // tetap menggunakan pembagian dan sisa dengan benar.
  test('large totals still preserve sum and max spread <= 1', () => {
    const input = [100000, 100001, 99999, 100002, 100000];
    const result = balancePlan(input);

    expect(totalOf(result.map((r) => r.balanced))).toBe(500002);

    const vals = result.map((r) => r.balanced);
    expect(Math.max(...vals) - Math.min(...vals)).toBeLessThanOrEqual(1);
  });

  // Test ini memastikan kalau jumlah sisa lebih kecil dari jumlah slot
  // dengan nilai yang sama, yang dipilih tetap mulai dari index paling awal.
  test('remainder smaller than the tie group only rewards the earliest ties', () => {
    // idx3 punya nilai terbesar, jadi dia mendapat prioritas terlebih dahulu.
    const result = balancePlan([4, 4, 4, 5]);
    expect(result.map((r) => r.balanced)).toEqual([4, 4, 4, 5]);

    // idx0 dan idx1 punya nilai awal yang sama.
    // Karena sisa = 2, keduanya mendapat tambahan +1.
    const result2 = balancePlan([4, 4, 3, 3]);
    expect(result2.map((r) => r.balanced)).toEqual([4, 4, 3, 3]);
  });
});