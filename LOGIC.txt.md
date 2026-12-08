# REKON — Dokumentasi Logika

Dokumen ini menjelaskan cara kerja aplikasi `Rekon Enterprise v4.html`: dari file diimpor sampai status rekonsiliasi tampil. Semua logika berjalan di browser dan tidak ada server.

---

## 1. Alur besar

```
Laporan Voucher (WMS)  ─┐
                        ├─► Cocokkan per nomor voucher ─► Status ─► KPI, grafik, tabel
Rekap Foto (Counthings) ─┘                                         └► Catatan, QAD, ekspor
```

Hasil rekonsiliasi hanya dihitung bila **kedua file sudah dimuat**. Bila baru satu yang ada, halaman menampilkan keterangan "Menunggu …".

---

## 2. Input data

### 2.1 Laporan Voucher (.xlsx / .xls / .csv)

Judul kolom dicari tanpa membedakan huruf besar/kecil, dan diawali teks berikut.

| Kolom | Pola judul | Wajib | Fungsi |
|---|---|---|---|
| No Voucher | `No Voucher` | Ya | Kunci pencocokan |
| Qty | `Qty` | Ya | Qty WMS |
| Tgl Voucher | `Tgl Voucher` | Tidak | Filter tanggal dan pengelompokan |
| Shift | `Shift` | Tidak | Filter dan rekap per shift |
| Group | `Group` | Tidak | Hak akses Team Shift dan filter grup |
| Nama Item | `Nama Item` | Tidak | Grafik item |
| No Lori | `No Lori` | Tidak | Pencarian dan daftar lori tanpa foto |
| Mesin | `Mesin` | Tidak | Ditampilkan di detail |
| PIC Timbang | `PIC…` | Tidak | Ditampilkan di tabel, detail, dan CSV |

Aturan baca:
- Sheet pertama yang dibaca.
- Baris yang nomor vouchernya tidak valid dilewati, dan jumlahnya diberi peringatan.
- Bila kolom wajib hilang, file ditolak dan **data sebelumnya tetap dipakai**.

### 2.2 Rekap Foto (.xlsx / .csv / tempel dari Google Sheet)

| Kolom | Pola judul | Fungsi |
|---|---|---|
| Nama Foto | `nama…` | Mengandung nomor voucher |
| Total Count | `count…` | Hasil hitung dari foto |
| Tanggal Foto | `tanggal…` atau `waktu…` | Memilih foto terakhir bila ganda |

- Sheet bernama `REKAP` diprioritaskan. Bila tidak ada, dipakai sheet pertama dan muncul info.
- Opsi tempel: kolom A:C, pemisah tab, titik koma, atau koma. Baris judul dibuang otomatis bila kolom pertamanya tidak mengandung angka.
- Baris tanpa Nama Foto diabaikan. Foto tanpa angka Total Count tetap dihitung, dan menghasilkan status OCR gagal.

---

## 3. Mengambil nomor voucher

Fungsi `vKey`: ambil **7 angka dari depan**. Spasi di antaranya diabaikan, dan karakter non-angka lain menghentikan pembacaan.

| Teks | Hasil |
|---|---|
| `4033996` | `4033996` |
| `4033996(1)` | `4033996` |
| `23323 54` | `2332354` |
| `ABC123` | tidak valid |

Nama foto yang tidak menghasilkan 7 angka masuk daftar "nama foto tidak terbaca" dan **diabaikan**.

Angka Qty dan Count dibersihkan dari titik, koma, dan spasi, lalu dibaca sebagai bilangan bulat.

---

## 4. Foto ganda

Beberapa foto dengan nomor voucher yang sama dihitung sebagai **satu**. Pilihannya diatur di halaman Data.

| Opsi | Aturan |
|---|---|
| Terakhir difoto (default) | Ambil foto dengan waktu terbaru yang punya count. Bila waktu sama, yang di urutan belakang menang. |
| Terbesar | Ambil foto dengan count terbesar. |

Hanya foto yang punya angka count yang bisa dipilih. Voucher dengan foto ganda diberi label "foto ganda ×N" dan bisa difilter lewat tab Foto ganda.

> Catatan: waktu foto dibaca dengan urutan `bulan/hari/tahun jam:menit`. Bila rekap Anda memakai `hari/bulan/tahun`, pemilihan "terakhir difoto" bisa keliru untuk tanggal yang harinya 12 ke bawah. Gunakan format yang sama konsisten di rekap.

---

### Nama foto dan foto ganda — mesin ts-3 / Rust

**Membaca nomor voucher dari nama foto.** Laporan WMS tetap dibaca ketat seperti v4. Nama foto (dibuat manusia/kamera) dibaca dua tahap:
1. Aturan v4: nama diawali 7 angka (spasi di depan diabaikan), contoh `4033996`, `4033996(1)`, `4033996.JPG`.
2. Bila tahap 1 gagal: diambil satu-satunya deretan **tepat 7 angka** di mana pun dalam nama, contoh `IMG_4033996.jpg`, `No 4033996 (2)`, `'4033996`. Deretan yang lebih panjang atau pendek diabaikan (mis. `IMG_20261207_080500` bukan voucher). Bila ada dua nomor berbeda dalam satu nama (mis. `foto 4033007 dan 4033008`), nama itu dinyatakan tidak terbaca agar tidak salah cocok.
Nama yang tetap tidak terbaca ditampilkan lengkap di menu Data ("N nama foto tidak terbaca") dan diabaikan.

**Foto ganda (satu nomor voucher, beberapa foto/baris).** Tiga aturan, dipilih di menu Data:

| Aturan | Cara memilih | Catatan |
|---|---|---|
| **Foto terbaru** (bawaan) | Foto dengan waktu paling baru; waktu sama/tak terbaca: baris yang lebih belakang | Bila foto terbaru gagal terbaca count-nya, statusnya **OCR gagal**; foto lama tidak dipakai diam-diam |
| Terbaru yang terbaca (v4) | Foto terbaru di antara yang count-nya terbaca | Perilaku asli v4 |
| Count terbesar | Count terbesar | Perilaku asli v4 |

Pilihan tersimpan per perangkat; pengguna lama otomatis beralih ke bawaan baru "Foto terbaru".

Format waktu juga mengenali bulan berbentuk nama: `7 Des 2026 08:05`, `07-Okt-2026 14.30`, `Rabu, 7 Desember 2026 8:05 PM`, dan jam dengan titik (`08.05`).

### Pembacaan waktu foto (kolom Tanggal Foto) — mesin ts-2 / Rust

Mode "terakhir difoto" memilih foto berdasarkan waktu. Mesin membaca waktu dengan aturan berikut (hasilnya diuji identik di TypeScript dan Rust dengan `fixtures/time-vectors.json`):

| Bentuk | Contoh | Keterangan |
|---|---|---|
| ISO | `2026-12-07 15:00`, `2026-12-07T15:00:09` | Pasti (tahun-bulan-hari). Disarankan. |
| Bergaris miring | `12/07/2026 3:00 PM`, `07/12/2026 15:00:09` | Bulan/hari/tahun atau hari/bulan/tahun, lihat di bawah. AM/PM dan detik dikenali. |
| Nomor seri Excel | `46363.3368` | Dihitung sebagai hari sejak 1899-12-30, tanpa pengaruh zona waktu. |
| Tidak terbaca | kosong, `25:00`, `13/13/2026` | Waktu = 0 (dianggap paling lama). |

Urutan tanggal bergaris miring **disimpulkan dari seluruh data**: bila ada angka pertama > 12 (mis. `20/11/2026`) berarti hari/bulan; bila ada angka kedua > 12 (mis. `11/20/2026`) berarti bulan/hari. Bila semua ≤ 12, dipakai bulan/hari (sama seperti v4) dan urutannya dianggap ambigu.

Peringatan tambahan (selalu di belakang peringatan v4, tidak mengubah hasil v4):
- **Format tanggal foto tidak konsisten**: ada bukti hari/bulan dan bulan/hari sekaligus.
- **N voucher berfoto ganda tanpa waktu foto yang terbaca**: foto terakhir dipilih berdasarkan urutan baris, bukan waktu.
- **N voucher berfoto ganda bergantung pada format tanggal**: pilihan foto berubah bila tanggal dibaca hari/bulan. Saran: pakai format tahun-bulan-hari.

Kontrak pengujian: baris hasil dan peringatan v4 identik dengan kode asli v4 pada 60 kasus acak; peringatan tambahan identik di TypeScript dan Rust (`fixtures/ext-issues.json`); 8 tes properti (acak) menjaga invarian (satu status sah per voucher, selisih = count − qty, hasil tidak bergantung pada urutan baris, idempoten); anggaran kecepatan 50.000 voucher < 1,5 detik (terukur ±165 ms).

## 5. Status rekonsiliasi

Dihitung per voucher. `selisih = count foto − qty WMS`.

| Kondisi | Status | Tindakan yang disarankan |
|---|---|---|
| Tidak ada foto dengan nomor ini | **Tidak ada foto** | Minta foto diunggah, lalu impor rekap terbaru |
| Ada foto, tidak satu pun punya count | **OCR gagal** | Foto ulang atau isi Total Count manual |
| selisih = 0 | **Sesuai** | Tidak ada |
| selisih > 0 | **Counthings lebih** | Cek fisik lori, mungkin voucher perlu dikoreksi |
| selisih < 0 | **Counthings kurang** | Foto ulang atau hitung ulang fisik |

### Foto tanpa voucher
Nomor ada di foto tetapi tidak ada di laporan voucher.
- Nomornya **di dalam rentang** nomor voucher terkecil sampai terbesar → status **Foto tanpa voucher**.
- Nomornya **di luar rentang** → tidak ditampilkan, hanya dihitung dan diberi info "foto di luar rentang" (biasanya periode lain).

---

## 6. Cakupan dan filter

Seluruh angka di layar (KPI, grafik, tabel) dihitung dari baris yang lolos **cakupan** berikut.

1. **Peran:** Team Shift hanya melihat voucher Grup miliknya. Supervisor dan Admin melihat semua.
2. **Tanggal, Grup, Shift:** sesuai pilihan.
3. **Item:** bila satu item dipilih dari grafik.
4. **Cari:** cocok dengan nomor voucher atau nomor lori.
5. **Tab status:** Semua, Perlu tindak lanjut, Sesuai, Tidak ada foto, Counthings lebih, Counthings kurang, OCR gagal, Foto tanpa voucher, Foto ganda.

Aturan khusus:
- Grafik "Item" mengabaikan filter item supaya semua item tetap terlihat.
- Grafik "Per grup & shift" mengabaikan filter grup dan shift.
- Filter tanggal otomatis kembali ke "Semua" bila tanggalnya tidak ada lagi di data baru.

**Perlu tindak lanjut** = status bukan Sesuai **dan** belum ditandai sudah dicek.

Urutan tabel: nomor voucher, Counthings kurang dulu, Counthings lebih dulu, atau Qty terbesar. Daftar dipecah per halaman (25 / 50 / 100 / 200 baris), dan pindah filter atau urutan selalu kembali ke halaman 1.

---

## 7. Rumus KPI

Semua dihitung dari voucher dalam cakupan, **tidak termasuk** "foto tanpa voucher".

| KPI | Rumus |
|---|---|
| Tingkat kesesuaian | Jumlah Sesuai ÷ jumlah voucher × 100% |
| Voucher / Foto | Jumlah voucher / jumlah voucher yang punya minimal satu foto |
| Qty WMS → Count foto | Σ qty dan Σ count, hanya untuk voucher yang punya count |
| Selisih | Σ count − Σ qty pada voucher yang punya count |
| Tanpa foto | Σ qty voucher berstatus Tidak ada foto |
| Perlu tindak lanjut | Status bukan Sesuai dan belum dicek |

---

## 8. Rekap per tanggal & shift (mengikuti sheet REKAP DATA)

Satu baris per kombinasi tanggal dan shift, dari voucher dalam cakupan peran dan filter tanggal.

| Kolom | Isi |
|---|---|
| Qty WMS | Σ qty voucher |
| Qty Counthings | Σ count foto |
| Qty QAD | Diisi manual oleh Supervisor atau Admin |
| Abnormal | Jumlah voucher yang statusnya bukan Sesuai |
| Status | Lihat tabel di bawah |

| Kondisi | Status |
|---|---|
| Qty QAD kosong | Belum diisi |
| QAD = WMS dan WMS = Counthings | **OK** |
| Lainnya | **Selisih** |

Qty QAD tersimpan di perangkat per kunci `tanggal|shift`. Team Shift hanya melihat.

---

## 9. Catatan dan verifikasi

- Setiap voucher bisa diberi **catatan**. Disimpan dengan nama pengisi dan waktu.
- Supervisor dan Admin bisa **menandai sudah dicek** pada voucher yang bukan Sesuai. Voucher itu keluar dari "Perlu tindak lanjut".
- "Simpan & berikutnya" dan "Sudah dicek ›" langsung membuka voucher berikutnya sesuai filter dan urutan aktif.
- Catatan terikat pada nomor voucher, jadi tetap ada saat data direset dan diimpor ulang.

---

## 10. Peran dan akses

| | Team Shift | Supervisor | Admin |
|---|---|---|---|
| Lihat voucher | Grup sendiri | Semua | Semua |
| Import data | Bila kebijakan mengizinkan | Ya | Ya |
| Isi catatan | Ya | Ya | Ya |
| Tandai sudah dicek | Tidak | Ya | Ya |
| Isi Qty QAD | Tidak | Ya | Ya |
| Ekspor CSV | Tidak | Ya | Ya |
| Kelola pengguna dan kebijakan | Tidak | Tidak | Ya |

Tampilan per peran (rekon-pro):

| | Team Shift | Supervisor | Admin |
|---|---|---|---|
| Menu | Tugas saya, Rekap QAD (lihat) | Daftar, Ringkasan, Rekap QAD, Data | sama dengan Supervisor |
| Beranda | "Tugas hari ini": angka besar voucher yang perlu ditangani + progres beres | "Antrian tindak lanjut": kartu antrian per grup A–D (klik = filter) + KPI | "Rekonsiliasi voucher": KPI + status data (peringatan, Google Sheet) |
| Tampilan awal daftar | Perlu tindak lanjut | Perlu tindak lanjut | Semua |
| Import / Google Sheet | Tidak ada | Ya | Ya |
| Reset data | Tidak | Tidak | Ya |

Filter awal "Perlu tindak lanjut" untuk Shift dan Supervisor bukan filter yang perlu dihapus (tidak muncul sebagai chip); pindah ke tab "Semua" untuk melihat semuanya.

Login:
- Pilih nama. **PIN bersifat opsional** (kebijakan "Wajib PIN", default mati). PIN awal akun bawaan adalah `1234`.
- Bila PIN wajib dan salah 5 kali, akun terkunci 30 detik.
- Harus ada minimal satu Admin aktif. Akun nonaktif tidak bisa masuk, catatannya tetap tersimpan.
- Seluruh tindakan penting dicatat di log aktivitas (300 terakhir).

> Keamanan: PIN disimpan sebagai hash sederhana di browser. Ini cukup untuk membedakan pengguna di perangkat bersama, **bukan** pengamanan data sungguhan. Siapa pun yang memegang file dan perangkatnya bisa mengubah data.

---

## 11. Pemeriksaan data otomatis

Muncul di halaman Data dan sebagai banner di halaman Rekonsiliasi.

- Voucher tanpa Grup A–D yang valid (tidak terlihat oleh Team Shift)
- Voucher tanpa tanggal, atau Qty 0
- Nomor voucher yang muncul lebih dari sekali (Qty bisa membengkak)
- Nama foto tidak terbaca 7 angka
- Foto gagal dibaca, foto tanpa voucher, foto di luar rentang
- Lebih dari 30% voucher belum ada foto (rekap kemungkinan belum lengkap atau beda periode)
- Penyimpanan browser bermasalah (mode Private atau penuh)

---

## 12. Penyimpanan

Semua di `localStorage` browser, per perangkat.

| Kunci | Isi |
|---|---|
| `rkv1` | Voucher dan foto hasil impor |
| `rkv.notes` | Catatan dan status sudah dicek |
| `rkv.qad` | Qty QAD per tanggal dan shift |
| `rkv.users`, `rkv.me`, `rkv.set`, `rkv.lock`, `rkv.log` | Pengguna, sesi, kebijakan, kunci login, log |

- **Data contoh** hanya untuk peragaan. Ditandai "DATA CONTOH", **tidak disimpan**, dan hilang saat impor pertama atau halaman dimuat ulang.
- Reset data menghapus voucher dan foto, tetapi catatan dan QAD tetap.
- Data tidak berpindah antar perangkat. Gunakan **Ekspor CSV** untuk cadangan atau laporan.

---

## 13. Ekspor

- **Ekspor CSV:** baris sesuai filter dan urutan aktif. Kolom: No Voucher, PIC Timbang, No Lori, Tanggal, Grup, Shift, Qty WMS, Count Foto, Selisih, Keterangan, Jml Foto, Waktu Foto, Status Cek, Catatan, Catatan Oleh.
- **Salin hasil:** isi yang sama, dalam format tab untuk ditempel ke Google Sheet atau Excel.
- **Lori tanpa foto:** daftar voucher berstatus Tidak ada foto (No Voucher, No Lori, Tanggal, Grup, Shift) untuk dikirim ke tim yang memotret.

---

## 14. Batasan yang perlu diketahui

- Aplikasi belum menyimpan kolom REVISI dan Keterangan Revisi seperti sheet. Padanannya baru "Sudah dicek".
- Qty QAD diisi manual, belum bisa di-import.
- Pembaca Excel dimuat dari internet. Tanpa koneksi saat halaman dibuka, gunakan opsi tempel dari Google Sheet untuk rekap foto.
- Tidak ada sinkronisasi antar perangkat atau pengguna.
