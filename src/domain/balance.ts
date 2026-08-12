
// Case 1 - Foundation: Understand and Balance


export interface BalancedSlot {
  // Posisi slot berbasis indeks-1 (1-based), selaras dengan urutan nilai masukan. 
  slotOrder: number;
  original: number;
  balanced: number;
  isActive: boolean;
}


// Eksepsi kustom (custom exception) untuk menangani anomali pada masukan data planning.

export class InvalidPlanInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPlanInputError';
  }
}

export function balancePlan(quantities: number[]): BalancedSlot[] {
  // Tahap 1: Validasi struktur dan batasan tipe data masukan.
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

  // Tahap 2: Identifikasi dan pemfilteran slot yang berstatus aktif.
  const activeIndices = quantities
    .map((q, i) => ({ q, i }))
    .filter((x) => x.q !== 0);

  // Tahap 3: Kalkulasi parameter dasar untuk proses pemerataan.
  const activeCount = activeIndices.length;
  const total = quantities.reduce((sum, q) => sum + q, 0);

  const balanced = new Array<number>(n).fill(0);

  if (activeCount > 0) {
    const base = Math.floor(total / activeCount);
    const remainder = total % activeCount;

    // Tahap 4: Pemberian nilai dasar (base) ke seluruh slot yang aktif.
    activeIndices.forEach((x) => {
      balanced[x.i] = base;
    });

    // Tahap 5: Penentuan prioritas untuk distribusi nilai sisa (remainder).
    // Prioritas utama diberikan pada nilai awal tertinggi;
    // Jika terjadi kesamaan nilai (tie), prioritas jatuh pada slot yang muncul lebih awal.
    const priority = [...activeIndices].sort((a, b) => {
      if (b.q !== a.q) return b.q - a.q;
      return a.i - b.i;
    });

    for (let k = 0; k < remainder; k++) {
      balanced[priority[k].i] += 1;
    }
  }

  // Tahap 6: Konstruksi dan pengembalian hasil akhir sesuai dengan kontrak antarmuka BalancedSlot.
  return quantities.map((q, i) => ({
    slotOrder: i + 1,
    original: q,
    balanced: balanced[i],
    isActive: q !== 0,
  }));
}