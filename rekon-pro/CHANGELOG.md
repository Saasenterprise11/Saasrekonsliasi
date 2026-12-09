# CHANGELOG

## 5.16.0 — 2026-12-09
**Clearing wajib validasi.**
- Voucher yang **belum sesuai** wajib punya **alasan clearing** yang bermakna sebelum *Simpan*, *Simpan & berikutnya*, atau *Sudah dicek*. Ditolak bila kosong, terlalu singkat (< 5 karakter), tidak bermakna (mis. `aaaaa`, `-----`), atau lebih dari 300 karakter. Voucher **Sesuai**: catatan opsional. *Buka kembali* tidak butuh alasan.
- Pesan galat muncul di bawah kolom (aria-invalid, role=alert), detail tetap terbuka dan fokus kembali ke kolom; galat hilang langsung begitu alasan sah. Penghitung karakter `n/300`. Semua pilihan "Isi cepat" otomatis sah.
- Pengaman di state: catatan dipotong 300 karakter, angka QAD maksimal 8 digit.
- Tes: `validate.test.ts` (9, termasuk acak) dan `e2e-clearing.py` (17 pemeriksaan). Tes usang `e2e-photo-names` dan `e2e-sheet-sync` disesuaikan dengan aturan nama foto terbaru dan pemantauan Sheet bawaan.

## Hasil clearing tampil saat impor
- Halaman Data punya kartu **Hasil clearing** yang terbarui langsung setiap kali impor selesai (spinner "Clearing dihitung…" selama file dibaca): jumlah satuan dikonversi, salah ketik diperbaiki, saran beda satuan, saran salah ketik; lalu daftar voucher yang dikoreksi/disarankan (saran yang butuh keputusan di atas), **filter PIC**, dan ketuk baris untuk membuka detail validasi.
- Notifikasi setelah impor menambahkan ringkasan ("Clearing: 2 satuan dikonversi, 2 saran perlu dicek").
- Team Shift hanya melihat koreksi untuk grupnya. Tes: `tools/e2e-clearing.py`.

## Persiapan deploy — Supabase & Vercel
- `supabase/migrations/` (3 berkas): skema, fungsi/RPC/trigger, RLS + hak akses + Realtime. Diuji di PostgreSQL 16: `bash tools/test-db.sh` (RLS per peran, impor oleh Team Shift, kunci QAD, pemetaan jam shift WIB).
- `vercel.json`, `.env.example`, `docs/DEPLOY.md`, `docs/DATABASE.md`. Aplikasi **belum** terhubung ke Supabase (masih `localStorage`); langkah penyambungan ada di `docs/DATABASE.md`.

## 5.16.0 — Sumber Apps Script (seperti Clearing)
- Menu Data menerima link web app Apps Script `/exec` + PIN (App_Reporting2026). Rekap dibaca server lewat `clearingData` (getDisplayValues), jadi tidak ada nama foto hilang akibat inferensi tipe gviz. Jalur Google Sheet biasa tetap ada. PIN disimpan di perangkat ini.

## 5.15.2
- Compare hanya untuk voucher yang diunggah: bila foto untuk nomor voucher itu belum lengkap di tarikan utama, Sheet dipindai dari bawah per 200 baris sampai nomor foto di bawah voucher terkecil, lalu digabung (tidak lagi bergantung pada seluruh ±19 ribu baris).

## 5.15.1
- Hanya voucher dari laporan yang diunggah yang dihitung: foto tanpa voucher tidak lagi masuk "Perlu tindak lanjut" maupun daftar bawaan; tetap bisa dilihat lewat filter status "Tanpa voucher".

## 5.3.3
- Sinkron Sheet: nama foto yang dikosongkan gviz (kolom campuran angka/teks) dipulihkan per potongan kecil (maks 250 baris, 4 permintaan paralel, potongan lama di-cache) sehingga tipe tiap potongan seragam. Sebelumnya satu potongan besar tetap kehilangan nama.

## 5.15.0 — 2026-12-09
**Diagnosis pencocokan + upload tanpa dobel.**
- **Diagnosa otomatis** ("kenapa tidak cocok?"): membandingkan rentang nomor voucher dengan rentang nomor foto. Bila rekap belum menjangkau nomor voucher (mis. voucher 4039123–4039217, foto terbaru hanya 4034062), muncul sebagai **banner di beranda** dan di urutan teratas "Pemeriksaan data", lengkap dengan sebab dan solusi. Juga mendeteksi cakupan foto rendah, selisih sistematis (mis. count selalu 0,5 × qty = beda satuan), voucher belum Close, dan qty 0.
- **Upload voucher tanpa dobel:** mode "gabungkan" (bawaan) memakai nomor voucher sebagai kunci. Voucher yang sudah **Close** tidak diubah atau digandakan (qty berbeda dilaporkan sebagai konflik); belum Close → diperbarui; naik jadi Close → diperbarui. Baris bernomor sama di dalam satu file digabung (Close didahulukan). Mode "ganti semua data" tetap ada. Ringkasan upload tampil (baru, dilewati, diperbarui).
- Status WMS ("Selesai Timbang", dst) tampil di detail voucher bila belum Close.
- Uji skala nyata `e2e-real-scale.py`: laporan WMS asli + Sheet tiruan 19.586 baris dengan 6 jenis selisih disuntik; semuanya terdeteksi; hasil tampil ±280 ms.
- Tes: merge (14, termasuk invarian acak), diagnosa (10). Total 207 tes unit.

## 5.3.2
- Sinkron Sheet: bandingkan baris terbaca dengan "Total Foto" di ringkasan sheet; bila kurang dari 98% tampil peringatan di status, log, dan label "Data tidak lengkap".

## 5.3.1
- Pencocokan foto kembali ketat: 7 angka dari depan nama foto = no voucher WMS (pembaca toleran dicabut di TS dan Rust; kasus fixture dihapus).

## 5.3.0 — Pemeriksaan data lanjutan
- `src/quality.ts`: peringatan count 0 (Qty > 0), foto ganda dengan count berbeda (+ berapa yang berubah status bila count terbesar), selisih ekstrem (≥3× / ≤⅓), voucher difoto ≥4×; skor "Kualitas data" 0–100 di halaman Data. Tidak mengubah status rekonsiliasi (paritas Rust/TS aman).

## 5.2.0 — Operator UX (mobile/tablet)
- Dialog konfirmasi sendiri untuk Reset data (menggantikan confirm() bawaan), pesan sukses setelah reset.
- Tombol simpan panel detail 48px; teks dasar 16px / tabel 15px di perangkat sentuh.
- Tes: tools/e2e-operator.cjs.

## 5.14.0 — 2026-12-08
Diuji dengan laporan WMS dan tab REKAP yang asli.
- **PIC timbang:** kini membaca kolom **Petugas Timbang** (mis. Wirja). Sebelumnya terbaca kolom pertama berawalan "PIC", yaitu *PIC Buat* (akun `produksi_la`), sehingga semua voucher menampilkan PIC yang sama.
- **Format tanggal foto bisa dipilih** di menu Data: otomatis (disarankan), hari/bulan/tahun, atau bulan/hari/tahun. Sheet asli memakai hari/bulan/tahun (`10/01/2026` = 1 Oktober).
- Tes regresi `rekapReal.test.ts` meniru struktur asli (blok RINGKASAN di kolom F:G, kolom tanpa judul, tanggal dd/mm/yyyy, nomor ganda `(1)`) dengan angka sintetis. Laporan WMS asli (95 voucher) terbaca 0 peringatan.

## 5.13.0 — 2026-12-08
**Pembacaan foto: nama berantakan dan "foto terbaru menang" (ts-3, Rust identik).**
- **Nama foto toleran:** `IMG_4033996.jpg`, `No 4033996 (2)`, `'4033996` kini terbaca (sebelumnya dianggap tidak terbaca karena tidak diawali angka). Deretan angka lain (tanggal-jam) diabaikan; dua nomor berbeda dalam satu nama ditolak agar tidak salah cocok. Laporan voucher WMS tetap ketat seperti v4.
- **Aturan baru "Foto terbaru" (bawaan):** bila satu voucher punya beberapa foto, foto terbaru yang dipakai. Bila foto terbaru gagal terbaca, status **OCR gagal** (tidak lagi diam-diam memakai foto lama). Aturan v4 tetap tersedia ("terbaru yang terbaca", "count terbesar"). Pengguna lama beralih ke bawaan baru.
- **Waktu foto:** bulan berbentuk nama (Des, Desember, Okt, Mei...) dan jam bertitik (08.05) dikenali.
- **Daftar nama foto tidak terbaca** lengkap di menu Data (bisa disalin).
- Pengujian: 12 kasus tulisan tangan dan 47 vektor waktu dipakai bersama TypeScript dan Rust; paritas v4 tetap lulus; e2e baru `e2e-photo-names.py`. Total 157 tes unit TypeScript + 13 tes Rust.

## Log Aktivitas rekap (Team Shift)
- Panel "Log aktivitas" di beranda Shift/Supervisor: status Rekap masuk / Menunggu / Terlambat / Gagal, Total record, Record baru, foto terakhir, dan sinkron terakhir.
- Setiap penarikan Google Sheet dicatat ([SOURCE] [CHECK] [VERIFY] [SYNC] [ERROR]); pesan sama tidak menumpuk, hanya diperbarui waktunya.

## 5.12.0 — 2026-12-07
**Mesin pencocokan lebih tajam (ts-2, Rust identik).**
- **Bug nyata diperbaiki:** waktu foto format ISO (`2026-12-07 15:00`) terbaca 0 sehingga foto terakhir salah pilih (voucher sesuai tampil "Counthings kurang"); format `dd/mm/yyyy` terbaca bulan/hari; AM/PM dan nomor seri Excel diabaikan. Kini semuanya terbaca benar, termasuk detik.
- **Urutan tanggal disimpulkan dari data** (hari/bulan vs bulan/hari), dengan peringatan jujur bila ambigu, bercampur, atau waktu tak terbaca pada voucher berfoto ganda.
- **Pilihan foto v4 tidak berubah** pada 60 kasus paritas; hanya peringatan tambahan yang muncul. Kontrak diperketat; `fixtures/time-vectors.json` (36 vektor dihitung independen dengan Python) dan `fixtures/ext-issues.json` dipakai TypeScript dan Rust.
- **Tes properti (fast-check):** 8 invarian diuji pada ribuan masukan acak. **Anggaran kecepatan:** 50.000 voucher ≈ 165 ms.
- Total 132 tes unit TypeScript + 12 tes Rust.

## 5.11.3 — 2026-12-07
Perbaikan diagnosis penarikan Google Sheet (Compare).
- **Pesan error akurat:** Sheet privat (Google mengalihkan ke login lalu browser memblokir) sebelumnya tampil sebagai "cek koneksi internet"; kini tampil langkah membagikan Sheet (Bagikan → Akses umum → Pelihat). Pesan terpisah untuk: link tidak ditemukan, offline, tab kosong, dan judul kolom salah (lengkap dengan solusinya).
- **Jalur cadangan:** bila endpoint gviz gagal, dicoba endpoint ekspor CSV Google.
- Status di menu Data kini menampilkan **jumlah baris terbaca** dan waktu terakhir hanya diisi bila penarikan berhasil.
- e2e `e2e-sheet-sync.py` menguji 10 skenario (berhasil, refresh otomatis, login HTML, diblokir, kolom salah, tab kosong, pulih). Unit test 80.

## 5.11.2 — 2026-12-07
- **Perbaikan menu Ekspor terpotong di ponsel:** menu (Lori tanpa foto, Salin hasil, Ekspor CSV) tidak lagi keluar layar. Di ponsel menu dijangkarkan ke tepi kanan baris aksi; di layar lebar tetap di bawah tombol. Diuji pada lebar 320/360/412/600/768/1024/1366.
- `e2e-responsive.py` kini memastikan menu Ekspor selalu berada di dalam layar.

## 5.11.1 — 2026-12-07
- **Daftar ponsel lebih ringkas:** baris Sesuai jadi satu baris angka ("1.440 → 1.440 · tanpa selisih"); baris bermasalah tetap menampilkan WMS/Count/Selisih sehingga menonjol dan lebih sedikit scroll.
- **Target sentuh ≥ 44px:** chip peringatan data, tautan Hubungkan Google Sheet, ringkasan lipat ("Panduan", "Cara membagikan Sheet"), dan tombol paginasi diperbesar area sentuhnya.
- **Team Shift:** menu "Ekspor" yatim diganti satu tombol jelas "Lori tanpa foto".
- **Hasil kosong yang informatif:** "Tidak ada yang perlu ditindaklanjuti" bila antrian bersih, atau "Tidak ada voucher yang cocok" dengan tombol Reset filter / Lihat semua voucher.

## 5.11.0 — 2026-12-07
**UI/UX berbeda per peran** (lihat LOGIC.txt.md §10).
- **Team Shift:** menu hanya "Tugas saya" dan Rekap QAD; beranda "Tugas hari ini" dengan angka besar voucher yang perlu ditangani dan progres beres; tab status ringkas (Semua · Perlu tindak lanjut · Sesuai); tanpa KPI penuh, Ringkasan, Import, dan Data.
- **Supervisor:** beranda "Antrian tindak lanjut" dengan kartu antrian per grup A–D (klik untuk memfilter), langsung membuka daftar yang belum beres.
- **Admin:** tetap gambaran penuh + status kesehatan data; satu-satunya peran yang bisa Reset data.
- Filter awal "Perlu tindak lanjut" (Shift & Supervisor) tidak ditampilkan sebagai chip. Rute `#/data` ditolak untuk Team Shift.
- e2e `e2e-shift-day.py` disesuaikan dengan tampilan baru.

## 5.10.0 — 2026-12-07
- **Palet putih-abu enterprise:** latar abu dingin (#f6f7f9), kartu putih, garis abu tipis, teks slate (#101828), aksen grafit untuk tombol utama dan tab aktif. Teal dan krem hangat dihapus. Warna keras hanya untuk status (hijau/merah/biru/oranye/ungu, gaya Untitled UI).
- Bayangan setipis garis pada kartu dan tombol; tautan bergaris bawah halus. Mode gelap slate-navy ikut disesuaikan.

## 5.9.1 — 2026-12-07
- **Menu Data:** satu kartu dua langkah (1 · Laporan voucher, 2 · Rekap foto). Google Sheet jadi jalur utama rekap foto; unggah file dan tempel dilipat sebagai "Cara lain". Tidak ada lagi blok Sheet ganda.
- **Detail voucher:** urutan baru angka kunci (WMS, Count, Selisih) → tindakan → catatan; data lain dilipat di "Rincian voucher". Tindakan terlihat tanpa scroll.
- **Rekap QAD:** angka dan kolom isian QAD sejajar vertikal.

## 5.9.0 — 2026-12-07
Redesain "lembar kerja gudang" (audit ala unslop → arah → perbaikan bertahap).
- **Warna & tipe:** latar kertas hangat, tinta gelap, satu aksen teal (pengganti biru Google); status memakai palet yang selaras. Angka memakai mono tabular; judul kolom tabel kapital kecil. Mode gelap ikut disesuaikan.
- **Header:** logo tally (hitungan) + wordmark REKON; label mesin dipindah ke kaki halaman (desktop) dan panel menu (ponsel).
- **KPI:** sejajar (bar progres di dasar sel, tidak menggeser baris). Ponsel hanya menampilkan 2 KPI aksi (Kesesuaian, Tindak lanjut); sisanya di "Rincian foto & qty".
- **Banner peringatan kuning** diganti chip kecil "N peringatan data".
- **Ponsel:** 3 dropdown + urutan dilipat jadi satu tombol "Filter & urutan" (menampilkan jumlah aktif); kolom cari menempel di bawah header.
- **Tabel:** 9 → 7 kolom (Lori·PIC dan Tanggal·Shift digabung dua baris); selisih 0 diredam, selisih ≠ 0 ditebalkan.
- Semua tes (79) dan e2e lulus.

## 5.8.0 — 2026-12-07
- **Rekap foto dari Google Sheet**: menu Data → tempel link Sheet (tab REKAP, atau tab sesuai `gid` di link; link "Publikasikan ke web" juga didukung). Dibaca sebagai CSV, tanpa server.
- **Refresh otomatis tiap 1 menit** (hanya saat tab terlihat; menyusul saat tab aktif kembali). Hitung ulang hanya bila isi Sheet berubah. Halaman tidak digambar ulang saat pengguna mengetik atau detail terbuka; ditunda sampai selesai. Halaman aktif tidak kembali ke halaman 1.
- **Tombol Compare** di beranda: tarik rekap terbaru + hitung ulang seketika, lalu ringkasan "N sesuai · M perlu tindak lanjut".
- Impor laporan voucher langsung memicu Compare bila Sheet sudah terhubung.
- Gagal tarik (Sheet privat/offline): data terakhir tetap dipakai, pesan solusi tampil di strip status dan menu Data.
- Refresh otomatis tidak menimpa data contoh. Pengaturan (link, on/off) tersimpan di perangkat.
- Tes: `src/sheetSync.test.ts` (9), `tools/e2e-sheet-sync.py`.

## 5.8.0 — 2026-12-07
- **Team Shift wajib bisa impor**: tab Data (impor voucher & foto, tempel data) kini ada untuk peran Shift di menu bawah/☰, tombol "Import data" di beranda, dan rute `#/data`. Sebelumnya diblokir di 4 tempat (izin `canImport`, menu, penjaga rute, pengalihan saat ganti peran).
- Tampilan Shift tetap dibatasi: hanya grupnya, hanya hari kerja ini, tanpa tab Ringkasan.
- Tes: `tools/e2e-shift-import.py` (impor file CSV voucher + foto sebagai Shift di 3 ukuran layar).

## 5.7.2 — 2026-12-07
- **Monitor "Rekap masuk?" diperbaiki**: perangkat baru memuat data contoh, dan sinkron otomatis dulu dilewati saat mode contoh sehingga monitor terus "Menunggu data". Kini Sheet tetap dipantau (data contoh tidak ditimpa); status, total, baru, dan cek terakhir hidup sejak awal.
- Ringkasan monitor menampilkan total · baru · "cek N dtk lalu" dan 2–3 rekap terbaru (no voucher · qty · waktu) tanpa perlu dibuka; log lengkap tetap bisa dibuka.
- "Baru" dihitung dari tarikan sukses sebelumnya, juga saat belum ada data.
- Tes: `tools/e2e-monitor.py` (Sheet tiruan: awal → data baru → gagal → pulih).

## 5.7.1 — 2026-12-07
- Tab Rekap QAD kini fokus: hanya judul singkat + isian QAD (tanpa tombol Compare, log, KPI, dan filter dari tab lain). QAD tidak lagi terpengaruh filter tersembunyi.
- Log "Rekap masuk?" dilipat jadi satu baris (status + total · baru); ketuk untuk melihat log lengkap. Daftar tugas naik ke atas layar ponsel.

## 5.7.0 — 2026-12-07
- Penanda warna status di tepi kiri baris voucher (tabel dan daftar ponsel); status OK tidak diberi warna agar yang bermasalah menonjol.
- KPI "Tingkat kesesuaian" kini punya progress bar dan warna hijau.
- Empty state yang jelas: ikon, penjelasan, tombol "Import data" dan "Coba data contoh".
- Halaman Data: langkah bernomor 1 dan 2 pada kotak impor.
- Satu aksi utama per layar: "Import data" jadi tombol sekunder bila data sudah dimuat.
- Paginasi ringkas di ponsel (‹ ›), fokus baris tabel lebih jelas untuk keyboard.

## 5.1.0 — 2026-12-07
- Desain ulang UI ke gaya enterprise yang datar: tanpa gradasi, bayangan, dan ikon dekoratif.
- Kerangka aplikasi: sidebar (≥1024px), bar atas + menu (tablet), bar atas + tab bawah (ponsel).
- Halaman Rekonsiliasi dipecah jadi tab: Daftar voucher (utama), Ringkasan, Rekap QAD.
- KPI jadi satu strip; filter tanggal/grup/shift berlaku di semua tab; aksi ekspor digabung di menu "Ekspor".
- Detail voucher: bottom sheet di ponsel, panel samping di tablet/desktop. Skeleton saat memuat, spinner saat membaca file (dari sesi UI paralel, digabung).
- Skrip uji responsif `tools/e2e-responsive.py` (390/820/1366px; butuh `vite --port 5199` + Playwright).
- Perbaikan: bayangan panel detail bocor saat tertutup; "0%" untuk persentase kecil kini "<1%".

## 5.7.0 — 2026-12-07
- Rekap QAD hanya untuk **shift yang sedang berjalan** (shift 1: 07.00–15.00, 2: 15.00–23.00, 3: 23.00–07.00; dini hari sebelum 07.00 masih shift 3 hari kerja kemarin). Isi Qty QAD lalu ketuk **Simpan**; berganti shift otomatis.
- **Riwayat**: daftar shift sebelumnya, default hanya yang **belum diisi**. Yang lupa diisi boleh diisi di sini; yang sudah terisi **terkunci** (Team Shift). SPV/Admin tetap bisa mengoreksi.
- Peran Shift: hari kerja berganti pukul 07.00 (bukan tengah malam), sehingga shift malam tidak terpotong.
- Perbaikan: tombol Simpan di Riwayat tidak aktif di ponsel (dicari dari pasangannya, bukan dari kunci).
- Tes: `tools/e2e-qad.py`, unit test kunci & shift berjalan.

## 5.6.0 — 2026-12-07
- Navigasi ala AppSheet untuk ponsel/tablet (<1024px): tab bawah (Daftar · Ringkasan · Rekap QAD · Data) + ikon ☰ di pojok kiri atas yang membuka panel menu (semua menu, pilihan Peran/Grup, info mesin). Judul layar aktif tampil di bar atas. Desktop (≥1024px) tetap memakai tab di atas.
- Tes: `tools/e2e-nav.py`; tes shift-day disesuaikan (peran kini dipilih lewat panel di ponsel).

## 5.5.0 — 2026-12-07
- Menu atas ala AppSheet di semua ukuran layar: Daftar · Ringkasan · Rekap QAD · Data. Sidebar, tab bawah, dan tab dalam halaman dihapus (duplikat). Ponsel: ikon di atas label, keempat menu selalu terlihat.

## 5.4.0 — 2026-12-07
- Peran Shift hanya melihat grupnya pada **hari ini** (tanggal lokal perangkat). Pergantian hari otomatis mengosongkan tampilan sampai data hari baru diimpor; pemilih tanggal disembunyikan, ada banner "Shift hari ini".
- SPV/Admin tetap melihat semua tanggal. Tes: `src/domain.test.ts`, `tools/e2e-shift-day.py`.

## 5.3.0 — 2026-12-07
- Tema ala AppSheet/Material: latar putih murni, garis tipis, teks #202124, satu aksen biru (#1a73e8); status memakai palet Google. Mode gelap menyesuaikan.

## 5.2.0 — 2026-12-07
- Tema baru: putih + abu netral dengan aksen grafit (industri/enterprise). Sidebar dan header kini terang; mode gelap abu arang. Warna status (hijau/merah/biru/oranye) tetap.

## 5.1.1 — 2026-12-07
- Catatan: dropdown "Isi cepat catatan" (5 pilihan umum), mengurangi mengetik di ponsel.
- Perbaikan bug: ketukan pertama pada baris/tombol hilang setelah mengetik di kolom cari (render ulang saat blur dihapus).
- Tes regresi `tools/e2e-regression.py` (ponsel portrait/landscape, tablet, desktop).

## 5.0.0 — 2026-12-06
- Port `Rekon Enterprise v4.html` ke Rust (WASM) + TypeScript + Tailwind v4 + Vite.
- Mesin TypeScript cadangan; tes paritas terhadap kode asli v4 (60 kasus).
- Tema SaaS enterprise (navy/indigo), mode terang/gelap.
- Responsif ponsel/tablet: kartu voucher, area sentuh 44px, safe area.
- Publikasi GitHub Pages dari branch `gh-pages` (build statis).
- Belum dipindahkan dari v4: login/PIN, manajemen pengguna, log aktivitas.
