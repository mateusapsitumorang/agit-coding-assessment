# VEH Production Planning Balancer (Full-stack)

Candidate token yang digunakan pada seed data dan konfigurasi project:

```text
VEH-MATEUSAS
```

> **Catatan:** `VEH-MATEUSAS` adalah candidate token yang digunakan pada project ini. Jika repository ini akan digunakan dengan token kandidat yang berbeda, sesuaikan nilai tersebut pada `seed.sql`, `.env`, dan konfigurasi terkait sebelum submit.

## Stack

* Node.js 20 + TypeScript 5
* Express 4 (REST API)
* PostgreSQL 16 (`pg` / node-postgres driver, raw SQL, tanpa ORM)
* Jest + Supertest untuk testing
* `pg-mem` untuk integration test
* Plain HTML/CSS/JS untuk UI sederhana

Unit test menjalankan fungsi balancing secara langsung. Integration test menjalankan Express app dengan `pg-mem` dan menggunakan migration yang sama dengan database sebenarnya, yaitu `migrations/001_init.sql`.

## Cara Menjalankan

### 1. Environment Variables

Salin file `.env.example` menjadi `.env`:

```bash
cp .env.example .env
```

Kemudian isi `.env` sesuai dengan kredensial PostgreSQL lokal:

```text
DATABASE_URL=postgres://<user>:<password>@localhost:5432/veh_planning
PORT=3000
```

Default user PostgreSQL biasanya adalah `postgres`.

File `.env` dibaca secara otomatis menggunakan package `dotenv` pada `src/server.ts` dan `scripts/migrate.ts`. Pastikan nilai `DATABASE_URL` sudah benar sebelum melanjutkan ke langkah berikutnya. Jika konfigurasi database tidak sesuai, aplikasi tidak dapat terhubung ke PostgreSQL.

### 2. Database

Buat database `veh_planning` terlebih dahulu menggunakan salah satu cara berikut.

**Command Line** (`psql` / `createdb` harus sudah tersedia di `PATH`):

```bash
createdb veh_planning
```

**pgAdmin (GUI)**

Jika `psql` atau `createdb` belum tersedia di `PATH`, terutama pada Windows setelah instalasi PostgreSQL baru, database dapat dibuat melalui pgAdmin:

1. Buka pgAdmin dan connect ke server PostgreSQL lokal.
2. Masukkan password PostgreSQL jika diminta.
3. Klik kanan **Databases** → **Create** → **Database...**
4. Isi **Name** dengan `veh_planning`.
5. Isi **Owner** dengan `postgres`.
6. Klik **Save**.

Setelah database dibuat, jalankan migration untuk membuat schema dan tabel:

```bash
npm run migrate
```

Untuk sekaligus memasukkan 10 data contoh dari `migrations/seed.sql`, gunakan:

**macOS / Linux:**

```bash
SEED=1 npm run migrate
```

**Windows PowerShell:**

```powershell
$env:SEED=1; npm run migrate
```

### 3. Aplikasi

Install dependency terlebih dahulu:

```bash
npm install
```

Kemudian jalankan aplikasi dalam mode development:

```bash
npm run dev
```

Aplikasi dapat diakses melalui:

```text
http://localhost:3000
```

UI sederhana tersedia di folder `/public`.

Untuk menjalankan aplikasi dalam mode production:

```bash
npm run build
npm start
```

### 4. Testing

Test tidak membutuhkan PostgreSQL server karena integration test menggunakan `pg-mem`.

```bash
npm test
npm run test:unit
npm run test:integration
```

* `npm test` menjalankan seluruh unit test dan integration test.
* `npm run test:unit` menjalankan test untuk fungsi balancing.
* `npm run test:integration` menjalankan test API dan persistence.

### 5. Analisis SQL (Case 3)

Query Case 3 dapat dijalankan menggunakan PostgreSQL:

```bash
psql veh_planning -f migrations/queries.sql
```

Semua query Case 3 berada di dalam satu file dan sudah diberi nomor sesuai task.

## API

| Method | Path                 | Behavior                                                                                                                                                                                                     |
| ------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| POST   | `/api/plannings`     | Memvalidasi input, menjalankan proses balancing, kemudian menyimpan data secara atomic. RequestCode yang sama akan mengembalikan data yang sudah ada dengan status `200`. Planning baru mengembalikan `201`. |
| GET    | `/api/plannings`     | Menampilkan history planning secara paginated dan diurutkan dari yang terbaru (`?page=&pageSize=`).                                                                                                          |
| GET    | `/api/plannings/:id` | Menampilkan detail input, output, total, status, dan timestamp.                                                                                                                                              |

## Data Model

Struktur data yang digunakan:

```text
planning
    ↓
planning_run
    ↓
planning_slot
```

`planning` menyimpan informasi utama planning.

`planning_run` menyimpan informasi setiap proses balancing.

`planning_slot` menyimpan detail masing-masing slot untuk suatu run.

`planning_run` digunakan supaya versi proses terakhir dari sebuah planning dapat diketahui dengan jelas. Saat mengambil data, aplikasi memilih run dengan `run_number` paling tinggi sehingga data yang ditampilkan selalu berasal dari proses terakhir.

Saat ini setiap planning hanya diproses satu kali sehingga `run_number` selalu `1`. Struktur ini tetap memungkinkan adanya proses ulang di kemudian hari tanpa harus mengubah schema utama.

## Asumsi

* Nilai `0` pada input dianggap sebagai slot tidak aktif. Balancer tidak mengubah status aktif atau tidak aktif tersebut.
* Jika hasil pembagian memiliki sisa, tambahan `+1` diberikan berdasarkan nilai awal terbesar. Jika nilainya sama, slot dengan index lebih kecil mendapat prioritas.
* Nilai negatif dan pecahan ditolak dan tidak dibulatkan secara otomatis.
* `quantities` dibatasi maksimal 31 slot dan setiap nilai maksimal `1,000,000`. Batas ini dapat disesuaikan melalui `MAX_SLOTS` dan `MAX_QUANTITY` di `planningService.ts`.
* `RequestCode` memiliki constraint `UNIQUE` di database sehingga duplicate request tetap dicegah meskipun ada request yang masuk secara bersamaan.
* Pengecekan duplicate `RequestCode` pada Case 3 tetap dilakukan untuk mengantisipasi kemungkinan adanya data lama sebelum constraint tersebut diterapkan.

## Trade-off

### Raw SQL

Project ini menggunakan raw SQL daripada ORM. Dengan cara ini query database dapat dilihat dan dijalankan secara langsung, terutama untuk kebutuhan Case 3. Transaction dan constraint juga lebih mudah terlihat tanpa adanya abstraction tambahan dari ORM.

### Tanpa Frontend Framework

UI dibuat menggunakan HTML, CSS, dan JavaScript biasa karena kebutuhan frontend hanya berupa UI sederhana. Tidak ada kebutuhan untuk menambahkan framework atau build tooling tambahan.

### `pg-mem` untuk Integration Test

Integration test menggunakan `pg-mem` supaya test dapat dijalankan tanpa PostgreSQL server.

`pg-mem` tidak mendukung seluruh syntax PostgreSQL. Karena itu, beberapa query pada `seed.sql` tetap diuji menggunakan PostgreSQL 16 secara langsung.

Migration `001_init.sql` digunakan langsung oleh integration test sehingga tidak diperlukan schema khusus untuk testing.

### Satu Run untuk Setiap Planning

Saat ini API hanya membuat planning baru dan belum menyediakan proses ulang untuk planning yang sudah ada. Karena itu, setiap planning hanya memiliki `run_number = 1`.

Struktur `planning_run` tetap digunakan karena membantu kebutuhan query Case 3 dan memungkinkan fitur re-processing ditambahkan nantinya.

## Seed Data

`migrations/seed.sql` menggunakan candidate token:

```text
VEH-MATEUSAS
```

Data seed mencakup beberapa kondisi:

1. Normal case
2. Semua slot bernilai `0`
3. Hanya satu slot aktif
4. Tie pada nilai awal
5. Distribusi dengan remainder
6. Nilai besar
7. Normal case dengan 7 slot
8. Normal case dengan jumlah slot lebih sedikit
9. Anomaly pada slot inactive dengan `balanced_quantity > 0`
10. Anomaly karena total original dan balanced tidak sama

Dua data terakhir memang dibuat tidak valid untuk menguji query anomaly pada Case 3 / Task 5.

## Yang Telah Diverifikasi dan Cara Pengujiannya

* `ALGORITHM.md` berisi pseudocode dan pembuktian invariant untuk Case 1 / Task 1.
* `tests/domain/balance.test.ts` menguji skenario utama, edge case, dan invariant balancing.
* `tests/integration/planning.api.test.ts` menguji proses create, balancing, replay berdasarkan RequestCode, validasi input, persistence, dan response `404`.
* Integration test menggunakan migration asli dari `migrations/001_init.sql`.
* `migrations/seed.sql` sudah dijalankan menggunakan PostgreSQL 16 untuk memastikan data seed dapat dimasukkan dengan benar.
* `migrations/queries.sql` juga sudah dijalankan menggunakan PostgreSQL 16 untuk mengecek hasil query Case 3.
* Dua data anomaly pada seed digunakan untuk memastikan query Task 5 dapat menemukan data yang bermasalah.

## Cara Menggunakan Aplikasi (UI)

Setelah server berjalan dengan:

```bash
npm run dev
```

buka:

```text
http://localhost:3000
```

Alurnya sebagai berikut:

1. Form **"Input rencana"** langsung tampil di halaman utama.
2. Isi **Request Code** dengan kode unik untuk transaksi ini, misalnya `REQ-001`. Field ini memastikan submit ulang dengan kode yang sama tidak membuat data duplikat.
3. Isi **Candidate Token** dengan `VEH-MATEUSAS`.
4. Isi **Jumlah slot**, misalnya `7` untuk rencana 7 hari (Senin–Minggu).
5. Klik **Generate slot input**. Akan muncul kolom input untuk setiap slot, misalnya Slot 1 sampai Slot 7.
6. Isi setiap slot dengan nilai rencana produksi.
7. Klik **Proses & Simpan**. Sistem akan memvalidasi input, menjalankan balancing logic (Case 1), lalu menyimpannya secara atomic.
8. Klik **Muat ulang history** untuk memuat daftar transaksi yang tersimpan dan diurutkan dari yang terbaru.
9. Klik salah satu item pada history untuk melihat **Detail transaksi**, termasuk input awal, hasil balancing, total awal, total hasil, dan status.

### Menguji Idempotency

Submit dua kali dengan **Request Code** yang persis sama, misalnya `REQ-001`.

Transaksi kedua tidak akan membuat data baru. Sistem akan mengembalikan data yang sudah tersimpan dari transaksi pertama.

### Menguji Validasi

Coba isi salah satu slot dengan angka negatif atau pecahan, misalnya:

```text
-1
```

atau:

```text
2.5
```

Kemudian klik **Proses & Simpan**.

Sistem harus menampilkan pesan error yang jelas dan tidak menyimpan data apa pun sehingga tidak terjadi partial data.
