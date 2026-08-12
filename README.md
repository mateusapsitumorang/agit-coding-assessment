# VEH — Production Planning Balancer (Full-stack)

Candidate token used throughout seed data / README: `VEH-MATEUSAS`

> **Catatan:** `VEH-MATEUSAS` adalah candidate token yang digunakan pada project ini. Jika repository ini akan digunakan dengan token kandidat yang berbeda, sesuaikan nilai tersebut pada `seed.sql`, `.env`, dan konfigurasi terkait sebelum submit.

## Stack

* Node.js 20 + TypeScript 5
* Express 4 (REST API)
* PostgreSQL 16 (`pg` / node-postgres driver, raw SQL, tanpa ORM)
* Jest + Supertest untuk testing
* `pg-mem` untuk integration test
* Plain HTML/CSS/JS untuk UI sederhana

Unit test menjalankan fungsi balancing secara langsung. Integration test menjalankan Express app dengan `pg-mem` dan menggunakan migration yang sama dengan database sebenarnya, yaitu `migrations/001_init.sql`.

## How to run

### 1. Database

Bagian ini diperlukan jika ingin menjalankan aplikasi menggunakan PostgreSQL asli.

```bash
createdb veh_planning
psql veh_planning -f migrations/001_init.sql
psql veh_planning -f migrations/seed.sql
export DATABASE_URL=postgres://<user>:<pass>@localhost:5432/veh_planning
```

`seed.sql` berisi data contoh untuk beberapa skenario dan dapat dilewati jika hanya ingin menjalankan aplikasi tanpa data awal.

### 2. App

```bash
npm install
npm run dev
```

Aplikasi dapat diakses melalui:

```text
http://localhost:3000
```

UI sederhana tersedia di folder `/public`.

Untuk menjalankan versi production:

```bash
npm run build
npm start
```

### 3. Tests

Test tidak membutuhkan PostgreSQL server karena integration test menggunakan `pg-mem`.

```bash
npm test
npm run test:unit
npm run test:integration
```

* `npm test` menjalankan seluruh unit dan integration test.
* `npm run test:unit` menjalankan test untuk fungsi balancing.
* `npm run test:integration` menjalankan test API dan persistence.

### 4. SQL analysis (Case 3)

Query Case 3 dapat dijalankan menggunakan PostgreSQL:

```bash
psql veh_planning -f migrations/queries.sql
```

Semua query Case 3 berada di dalam satu file dan sudah diberi nomor sesuai task.

## API

| Method | Path                 | Behavior                                                                                                                                                                       |
| ------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| POST   | `/api/plannings`     | Validasi input → proses balancing → simpan secara atomic. RequestCode yang sama akan mengembalikan data yang sudah ada dengan status `200`. Planning baru mengembalikan `201`. |
| GET    | `/api/plannings`     | Menampilkan history planning secara paginated dan diurutkan dari yang terbaru (`?page=&pageSize=`).                                                                            |
| GET    | `/api/plannings/:id` | Menampilkan detail input, output, total, status, dan timestamp.                                                                                                                |

## Data model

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

`planning_run` digunakan supaya versi proses terakhir dari sebuah planning bisa diketahui dengan jelas. Saat mengambil data, aplikasi memilih run dengan `run_number` paling tinggi sehingga data yang ditampilkan selalu berasal dari proses terakhir.

Saat ini setiap planning hanya diproses satu kali sehingga `run_number` selalu `1`. Struktur ini tetap memungkinkan adanya proses ulang di kemudian hari tanpa harus mengubah schema utama.

## Assumptions

* Nilai `0` pada input dianggap sebagai slot tidak aktif. Balancer tidak mengubah status aktif atau tidak aktif tersebut.
* Jika hasil pembagian memiliki sisa, tambahan `+1` diberikan berdasarkan nilai awal terbesar. Jika nilainya sama, slot dengan index lebih kecil mendapat prioritas.
* Nilai negatif dan pecahan ditolak dan tidak dibulatkan secara otomatis.
* `quantities` dibatasi maksimal 31 slot dan setiap nilai maksimal `1,000,000`. Batas ini dapat disesuaikan melalui `MAX_SLOTS` dan `MAX_QUANTITY` di `planningService.ts`.
* `RequestCode` memiliki constraint `UNIQUE` di database sehingga duplicate request tetap dicegah meskipun ada request yang masuk secara bersamaan.
* Pengecekan duplicate `RequestCode` pada Case 3 tetap dilakukan untuk mengantisipasi kemungkinan adanya data lama sebelum constraint tersebut diterapkan.

## Trade-offs

### Raw SQL

Project ini menggunakan raw SQL daripada ORM. Dengan cara ini query database dapat dilihat dan dijalankan secara langsung, terutama untuk kebutuhan Case 3. Transaction dan constraint juga lebih mudah terlihat tanpa adanya abstraction tambahan dari ORM.

### Tanpa frontend framework

UI dibuat menggunakan HTML, CSS, dan JavaScript biasa karena kebutuhan frontend hanya berupa UI sederhana. Tidak ada kebutuhan untuk menambahkan framework atau build tooling tambahan.

### `pg-mem` untuk integration test

Integration test menggunakan `pg-mem` supaya test dapat dijalankan tanpa PostgreSQL server.

`pg-mem` tidak mendukung seluruh syntax PostgreSQL. Karena itu, beberapa query pada `seed.sql` tetap diuji menggunakan PostgreSQL 16 secara langsung.

Migration `001_init.sql` digunakan langsung oleh integration test sehingga tidak diperlukan schema khusus untuk testing.

### Satu run untuk setiap planning

Saat ini API hanya membuat planning baru dan belum menyediakan proses ulang untuk planning yang sudah ada. Karena itu, setiap planning hanya memiliki `run_number = 1`.

Struktur `planning_run` tetap digunakan karena membantu kebutuhan query Case 3 dan memungkinkan fitur re-processing ditambahkan nantinya.

## Seed data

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

## What was verified, and how

* `ALGORITHM.md` berisi pseudocode dan pembuktian invariant untuk Case 1 / Task 1.
* `tests/domain/balance.test.ts` menguji skenario utama, edge case, dan invariant balancing.
* `tests/integration/planning.api.test.ts` menguji proses create, balancing, replay berdasarkan RequestCode, validasi input, persistence, dan response `404`.
* Integration test menggunakan migration asli dari `migrations/001_init.sql`.
* `migrations/seed.sql` sudah dijalankan menggunakan PostgreSQL 16 untuk memastikan data seed dapat dimasukkan dengan benar.
* `migrations/queries.sql` juga sudah dijalankan menggunakan PostgreSQL 16 untuk mengecek hasil query Case 3.
* Dua data anomaly pada seed digunakan untuk memastikan query Task 5 dapat menemukan data yang bermasalah.

## Not yet done / would do next with more time

Beberapa hal belum dibuat karena tidak termasuk kebutuhan utama project:

* Authentication dan authorization pada API.
* Rate limiting pada `POST /api/plannings`.
* Migration runner. Saat ini file SQL masih dijalankan secara manual. Untuk project yang lebih panjang, migration runner seperti `node-pg-migrate` dapat digunakan.

## Cara pakai aplikasi (UI)

Setelah server jalan (`npm run dev`) dan `http://localhost:3000` dibuka di browser, alurnya seperti ini:

1. Form **"Input rencana"** langsung tampil di halaman utama.
2. Isi **Request Code** dengan kode unik untuk transaksi ini, misalnya `REQ-001`. Field ini yang bikin submit ulang dengan kode yang sama tidak membuat data duplikat (lihat behavior `POST /api/plannings` di atas).
3. Isi **Candidate Token** dengan `VEH-MATEUSAS`.
4. Isi **Jumlah slot**, misalnya `7` untuk rencana 7 hari (Senin–Minggu).
5. Klik **Generate slot input** — akan muncul kolom input per slot (Slot 1 s/d Slot 7).
6. Isi tiap slot dengan nilai rencana produksi. Contoh dari soal:
7. Klik **Proses & Simpan**. Sistem akan memvalidasi input, menjalankan balancing logic (Case 1), lalu menyimpannya secara atomic. Untuk contoh di atas, hasil yang seharusnya muncul:
8. Klik **Muat ulang history** untuk memuat daftar transaksi yang tersimpan, diurutkan dari yang terbaru.
9. Klik salah satu item di history untuk melihat **Detail transaksi**: input awal, hasil balancing, total awal, total hasil, dan status.

**Menguji idempotency:** submit dua kali dengan Request Code yang persis sama (misalnya `REQ-001` lagi) transaksi kedua tidak akan membuat data baru, dan respons yang dikembalikan tetap konsisten dengan data pertama yang sudah tersimpan.

**Menguji validasi:** coba isi salah satu slot dengan angka negatif atau pecahan (misal `-1` atau `2.5`) lalu Proses & Simpan — sistem harus menampilkan pesan error yang jelas dan tidak menyimpan data apa pun (tidak ada partial data).

