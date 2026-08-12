import { balancePlan, InvalidPlanInputError } from '../domain/balance';
import { PlanningRepository, PlanningRecord } from '../repositories/planningRepository';


//  Eksepsi kustom untuk menangani kesalahan validasi input dari sisi klien.
//  Digunakan agar lapisan pengontrol (Controller) dapat membedakan antara 
//  kesalahan pengguna (400 Bad Request) dan kesalahan sistem (500 Internal Server Error).
 
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

// Batasan logis (sanity bound): Dibatasi maksimal 31 slot (merepresentasikan satu bulan kalender maksimum).
const MAX_SLOTS = 31; 
// Mitigasi overflow: Mengakomodasi persyaratan "nilai di luar batas tipe data yang dipilih".
const MAX_QUANTITY = 1_000_000; 


//  Kelas Layanan (Service Layer) untuk entitas Planning.
//  Bertindak sebagai orkestrator sentral yang membungkus aturan bisnis (Domain Logic),
//  validasi parameter antarmuka, dan abstraksi penyimpanan (Repository Layer).
 
export class PlanningService {
  constructor(private readonly repo: PlanningRepository) {}

  
  //  Memproses pembuatan entitas rencana (planning) baru.
  //  Mengorkestrasi siklus validasi input, pencegahan duplikasi (idempotensi), kalkulasi domain, 
  //  serta persistensi data secara atomik.
   
  async processPlanning(input: {
    requestCode: unknown;
    candidateToken: unknown;
    quantities: unknown;
  }): Promise<{ record: PlanningRecord; isReplay: boolean }> {
    const requestCode = this.assertString(input.requestCode, 'requestCode');
    const candidateToken = this.assertString(input.candidateToken, 'candidateToken');

    // Case 2: Pengecekan Idempotensi (Idempotency Check).
    // Apabila klien mengirimkan RequestCode yang sudah terdaftar pada sistem, 
    // sistem tidak akan memicu proses komputasi duplikat, melainkan mengembalikan 
    // riwayat transaksi sebelumnya (replay).
    const existing = await this.repo.findByRequestCode(requestCode);
    if (existing) {
      return { record: existing, isReplay: true };
    }

    // Validasi integritas struktur masukan (Structural Validation)
    if (!Array.isArray(input.quantities)) {
      throw new ValidationError('quantities must be an array of numbers');
    }
    if (input.quantities.length === 0) {
      throw new ValidationError('quantities must not be empty');
    }
    if (input.quantities.length > MAX_SLOTS) {
      throw new ValidationError(`quantities must not exceed ${MAX_SLOTS} slots`);
    }

    // Validasi tipe dan rentang nilai untuk setiap slot individu (Boundary Validation)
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
      // Mendelegasikan kalkulasi pemerataan beban (balancing) ke fungsi Domain murni
      balanced = balancePlan(input.quantities as number[]);
    } catch (err) {
      // Memetakan eksepsi internal domain menjadi eksepsi validasi yang dapat dicerna 
      // oleh lapisan transport (HTTP layer)
      if (err instanceof InvalidPlanInputError) {
        throw new ValidationError(err.message);
      }
      throw err;
    }

    // Menyimpan data masukan dan hasil komputasi secara atomik ke dalam basis data
    const record = await this.repo.createWithSlots({
      requestCode,
      candidateToken,
      slots: balanced,
    });

    return { record, isReplay: false };
  }

  
  //  Mengambil daftar riwayat (history) transaksi dengan dukungan parameter paginasi.
  //  @param page Halaman logis yang diminta (berbasis indeks 1 / 1-indexed).
  //  @param pageSize Kapasitas muat data per halaman.
   
  async getHistory(page: number, pageSize: number) {
    // Normalisasi dan pembatasan parameter paginasi (Pagination constraint enforcement)
    // untuk mencegah beban kueri berlebih (misal: membatasi maksimum 50 baris per eksekusi).
    const limit = Math.min(Math.max(pageSize, 1), 50);
    const offset = Math.max(page - 1, 0) * limit;
    
    return this.repo.list(limit, offset);
  }

  
  //  Mengambil detail komprehensif dari sebuah transaksi berdasarkan pengidentifikasi internal.
  //  @param planningId Pengidentifikasi unik (UUID) pada tabel planning.

  async getDetail(planningId: string): Promise<PlanningRecord | null> {
    return this.repo.findById(planningId);
  }

  
  //  Metode utilitas internal untuk memvalidasi dan menormalisasi input bertipe untaian karakter (string).

  private assertString(value: unknown, field: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new ValidationError(`${field} is required`);
    }
    return value.trim();
  }
}