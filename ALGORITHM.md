# Dokumentasi Algoritma: Production Planning Balancer

## 1. Pernyataan Masalah

Diberikan array `quantities[1..n]` berisi bilangan bulat non-negatif. Total nilai harus didistribusikan secara merata hanya ke slot yang **aktif** (`original != 0`).

Ketentuan:
- Total akhir harus sama dengan total awal.
- Slot dengan nilai awal `0` harus tetap `0`.
- Selisih nilai antar-slot aktif maksimal `1`.

## 2. Asumsi dan Batasan

- Status aktif ditentukan berdasarkan nilai **awal**, bukan hasil distribusi.
- Sisa pembagian diberikan berdasarkan **nilai original terbesar**, lalu **indeks terkecil** jika nilainya sama.
- Input harus berupa bilangan bulat non-negatif. Input tidak valid akan menghasilkan `InvalidInputError`.
- Array kosong dan array yang seluruhnya `0` merupakan input valid.
- Validasi `Candidate Token` dan `RequestCode` berada di luar fungsi ini.

## 3. Pseudocode

```text
function balancePlan(quantities):
    validate all values are non-negative integers

    if quantities is empty:
        return []

    active = indices where quantities[i] != 0
    total = sum(quantities)
    balanced = array of zeros

    if active is not empty:
        base = floor(total / length(active))
        remainder = total mod length(active)

        set balanced[i] = base for each active i

        priority = sort active by:
            1. original value descending
            2. index ascending

        for k = 0 to remainder - 1:
            balanced[priority[k]] += 1

    return balanced

## 4. Kompleksitas

- **Waktu:** `O(n log n)` karena proses sorting.
- **Ruang:** `O(n)` untuk indeks aktif, prioritas, dan output.
- Sorting dipilih karena jumlah slot maksimal hanya 31 hari sehingga lebih sederhana dan mudah dipelihara.

## 5. Pembuktian Invarian

- **Total tetap:** `activeCount × base + remainder = total`, sehingga total akhir sama dengan total awal.
- **Slot non-aktif tetap `0`:** hanya indeks aktif yang dimodifikasi.
- **Pemerataan:** setiap slot aktif mendapat `base` atau `base + 1`, sehingga `max - min ≤ 1`.