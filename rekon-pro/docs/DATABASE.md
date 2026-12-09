# Database (Supabase / PostgreSQL)

Skema ada di `supabase/migrations/` (3 berkas, jalankan berurutan). Sudah diuji di PostgreSQL 16:
`bash tools/test-db.sh` (butuh PostgreSQL lokal; menjalankan migrasi + `supabase/tests/rls_test.sql`).

> **Status:** database ini **belum terhubung ke aplikasi**. Aplikasi masih menyimpan data di `localStorage`
> perangkat. Dokumen ini menyiapkan sisi server; langkah penyambungan ada di bagian terakhir.

## Tabel

| Tabel | Isi | Kunci |
|---|---|---|
| `profiles` | Peran (`shift`/`spv`/`admin`), grup A–D, `aktif`. Akun baru **nonaktif**. | `id` = `auth.users.id` |
| `vouchers` | Laporan WMS: tgl, shift, grup, item, mesin, lori, PIC, qty | `no` (7 angka = `Voucher.k`) |
| `photos` | Rekap foto Counthings: nama foto, count (null = OCR gagal), waktu mentah | `id`, unik `(n, t)` |
| `voucher_notes` | Catatan & status "sudah dicek" per voucher | `voucher_no` |
| `qad_entries` | Qty QAD per shift | `(tgl, sh, gr)` |
| `import_batches` | Audit: siapa impor apa, kapan | `id` |

```mermaid
erDiagram
  auth_users ||--o| profiles : "1 akun = 1 profil"
  auth_users ||--o{ import_batches : oleh
  import_batches ||--o{ vouchers : batch_id
  import_batches ||--o{ photos : batch_id
  vouchers ||--o| voucher_notes : "no = voucher_no (tanpa FK)"
  profiles ||--o{ qad_entries : filled_by
```

## Siapa boleh apa

| | Team Shift | Supervisor | Admin | Tanpa login / akun nonaktif |
|---|---|---|---|---|
| Lihat voucher | grupnya, sampai hari kerja ini | semua | semua | ✗ |
| Impor voucher & foto | ✓ (lewat RPC) | ✓ | ✓ | ✗ |
| Tulis langsung ke `vouchers`/`photos` | ✗ | ✗ | ✗ | ✗ |
| Catatan | voucher yang terlihat | semua | semua | ✗ |
| QAD | grupnya; **terkunci** setelah shift lewat bila sudah terisi | semua, bebas koreksi | semua | ✗ |
| Lihat audit impor | ✗ | ✓ | ✓ | ✗ |
| Ubah peran/grup/aktif | ✗ | ✗ | ✓ (`admin_set_profile`) | ✗ |
| `reset_data()` | ✗ | ✗ | ✓ | ✗ |

Mengapa impor lewat RPC: Team Shift mengimpor laporan WMS **lengkap** (semua grup) tetapi hanya boleh **melihat**
bagiannya. `INSERT … ON CONFLICT` biasa gagal terhadap RLS untuk baris yang tak terlihat, jadi `upsert_vouchers` /
`upsert_photos` berjalan dengan hak fungsi (`SECURITY DEFINER`) setelah memeriksa `my_role()`.

## Fungsi

| Fungsi | Guna |
|---|---|
| `upsert_vouchers(jsonb)` | Impor voucher. Baris: `{no, tgl, sh, gr, item, mc, lo, pic, qty}` (`no` = `Voucher.k`). Duplikat dalam satu paket: baris terakhir. ≤ 5.000 baris per panggilan. |
| `upsert_photos(jsonb)` | Impor foto. Baris: `{n, c, t}` (`c` boleh `null`). |
| `reset_data()` | Hapus voucher & foto (catatan & QAD tetap). Admin. |
| `admin_set_profile(id, role, grup, aktif, nama)` | Kelola pengguna. Admin tak bisa menurunkan dirinya. |
| `current_shift(now)` / `shift_day(now)` | Shift berjalan (WIB): 1 = 07–15, 2 = 15–23, 3 = 23–07; sebelum 07.00 masih hari kerja kemarin. Sama dengan `domain.ts`. |

## Menambah migrasi

Buat berkas baru `supabase/migrations/<yyyymmddhhmmss>_<nama>.sql`; **jangan** mengubah berkas yang sudah dijalankan
di produksi. Jalankan `bash tools/test-db.sh`, lalu `supabase db push` (atau tempel di SQL Editor).

## Cadangan & pemulihan

Supabase Pro: backup harian otomatis (+ PITR opsional). Paket Free **tanpa** backup: ekspor berkala
(`pg_dump` dari connection string di Project Settings → Database).

## Langkah penyambungan aplikasi (belum dikerjakan)

1. `npm i @supabase/supabase-js`; buat klien dari `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.
2. Login (Supabase Auth) menggantikan pemilih peran; peran & grup dibaca dari `profiles`.
3. Impor file → `upsert_vouchers` / `upsert_photos` dalam potongan 5.000 baris (setelah `ingest.ts` memvalidasi).
4. Baca `vouchers`/`photos` dari Supabase ke `S.v` / `S.f`; catatan & QAD ke `voucher_notes` / `qad_entries`.
5. Berlangganan Realtime (tabel sudah masuk publikasi `supabase_realtime`, RLS tetap berlaku).
6. Migrasi data lama: ekspor `localStorage` (`rkv1`, `rkv.notes`, `rkv.qad`) lalu impor sekali.
