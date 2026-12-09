# Panduan deploy: Supabase + Vercel

Estimasi 30–45 menit pertama kali. Urutan penting: **database dulu, lalu Vercel**.

> Aplikasi hari ini berjalan tanpa server (data di `localStorage`). Deploy ke Vercel saja sudah cukup untuk
> menayangkan aplikasinya. Supabase baru terpakai setelah langkah penyambungan di `docs/DATABASE.md`.

## A. Supabase

1. **Buat proyek** di supabase.com → New project. Pilih region terdekat (mis. Singapore), simpan *database password*.
2. **Jalankan migrasi**, pilih salah satu:
   - *SQL Editor:* tempel dan jalankan berurutan `supabase/migrations/…0001_schema.sql`, `…0002_functions.sql`, `…0003_security.sql`.
   - *CLI:* `npm i -g supabase` → `supabase login` → `supabase link --project-ref <ref>` → `supabase db push`.
3. **Auth → Providers → Email:** aktifkan. Rekomendasi: **matikan "Allow new users to sign up"** dan buat akun lewat
   Authentication → Users → *Add user / Invite*. Akun baru tetap **nonaktif** sampai admin mengaktifkannya (langkah 5).
4. **Auth → URL Configuration:** isi *Site URL* dengan alamat Vercel produksi; tambahkan alamat preview (`https://*-<tim>.vercel.app`)
   ke *Redirect URLs*.
5. **Admin pertama** (sekali saja, di SQL Editor, setelah membuat akunnya di Authentication → Users):
   ```sql
   update public.profiles
      set role = 'admin', aktif = true, nama = 'Nama Admin'
    where id = (select id from auth.users where email = 'admin@perusahaan.com');
   ```
   Pengguna berikutnya dikelola admin lewat `select public.admin_set_profile('<uuid>', 'shift', 'B', true, 'Nama');`
   (Team Shift wajib punya grup A–D).
6. **Catat kunci:** Project Settings → API → *Project URL* dan *Publishable (anon) key*. **Jangan** memakai `service_role` di aplikasi.
7. **Verifikasi:** Database → Advisors (Security) tidak boleh menampilkan *"RLS disabled"*. Uji cepat sebagai Team Shift
   (lihat bagian "Uji pasca-deploy").

## B. Vercel

1. vercel.com → **Add New → Project** → impor repo `Saasenterprise11/Saasrekonsliasi`.
2. **Root Directory: `rekon-pro`** (aplikasinya ada di subfolder). `vercel.json` sudah mengatur framework Vite,
   `npm ci`, `npm run build`, keluaran `dist`, serta header keamanan dan cache.
3. **Node.js Version: 22.x** (Settings → General).
4. **Environment Variables** (Production + Preview; lihat `.env.example`):
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Variabel `VITE_*` tertanam di bundel, jadi hanya kunci publik.
5. **Deploy.** Setiap push ke `main` = deploy produksi; branch lain = preview.
6. **Domain:** Settings → Domains → tambahkan domain, ikuti instruksi DNS, lalu perbarui *Site URL* di Supabase (A.4).

Catatan:
- Routing memakai hash (`#/data`), jadi **tidak perlu** aturan rewrite SPA.
- Build Vercel memakai mesin **TypeScript**. Mesin Rust/WASM butuh `core/pkg`: bangun di CI atau lokal
  (`npm run build:wasm`) dan commit hasilnya bila ingin dipakai di Vercel. Belum diuji di lingkungan ini.
- Periksa ketentuan paket terbaru: paket gratis Vercel (Hobby) ditujukan untuk penggunaan pribadi non-komersial,
  dan proyek gratis Supabase dapat dijeda bila lama tidak aktif. Untuk operasional gudang, pertimbangkan paket berbayar.

## C. Uji pasca-deploy (checklist)

- [ ] Halaman terbuka, tidak ada galat di konsol; header menampilkan nama mesin.
- [ ] Tanpa login: permintaan ke tabel mengembalikan kosong/ditolak (cek lewat `curl` dengan anon key).
- [ ] Login Team Shift Grup A: hanya voucher Grup A (sampai hari kerja ini) yang tampil; Grup B tidak.
- [ ] Team Shift bisa **impor** laporan voucher dan melihat hasilnya.
- [ ] QAD: shift berjalan bisa disimpan; shift lampau yang sudah terisi terkunci; yang lupa diisi bisa diisi lewat Riwayat.
- [ ] Hanya Admin yang bisa `reset_data()` dan mengubah peran.
- [ ] Tampilan di ponsel (portrait/landscape) dan tablet.

## D. Rollback & pemeliharaan

- **Aplikasi:** Vercel → Deployments → pilih deploy lama → *Promote to Production* (instan).
- **Database:** buat migrasi baru untuk perubahan; jangan edit berkas lama. Cadangkan sebelum migrasi besar (lihat `docs/DATABASE.md`).
- **Kunci bocor:** putar (rotate) di Supabase → Settings → API, perbarui di Vercel, deploy ulang.
- **Token GitHub** yang pernah ditempel di chat/dokumen: cabut di GitHub → Settings → Developer settings, buat baru bila perlu.
- **Hardening lanjutan (opsional):** tambahkan `Content-Security-Policy` di `vercel.json` setelah daftar domain yang
  dipakai aplikasi pasti (`*.supabase.co`, `docs.google.com`, `script.google.com`). Uji dengan `Content-Security-Policy-Report-Only` dulu.
