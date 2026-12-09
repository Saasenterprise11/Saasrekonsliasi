# REKON Pro

Rekonsiliasi voucher WMS vs foto Counthings. Versi baru dari `Rekon Enterprise v4.html`
dengan kombinasi **Rust (WebAssembly)** + **TypeScript** + **Tailwind CSS v4** + **Vite**.
Aturan bisnisnya sama persis dengan `LOGIC.txt.md` di folder induk.

Dokumen lanjutan: [docs/DEPLOY.md](docs/DEPLOY.md) · [docs/DATABASE.md](docs/DATABASE.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [CHANGELOG.md](CHANGELOG.md) · [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md)

## Arsitektur

| Lapisan | Isi |
|---|---|
| `core/` (Rust) | Inti perhitungan: `vkey`, foto ganda, status, peringatan data. Dikompilasi ke WASM. |
| `src/engine/` | Pemuat mesin. Memakai Rust/WASM bila `core/pkg` ada; bila tidak, otomatis memakai mesin TypeScript yang perilakunya identik. |
| `src/domain.ts` | Cakupan peran, filter, KPI, rekap per tanggal/shift, ekspor CSV. Murni, tanpa DOM. |
| `src/ingest.ts` | Baca Excel/CSV/tempelan, deteksi kolom, pesan galat. File ditolak tidak menimpa data lama. |
| `src/ui/`, `src/main.ts` | Tampilan (Tailwind, terang/gelap, responsif) dan penanganan event. |

Kunci `localStorage` sama dengan aplikasi lama (`rkv1`, `rkv.notes`, `rkv.qad`), jadi data
dan catatan di browser yang sama tetap terbaca.

## Menjalankan

```bash
npm install
npm run dev            # pengembangan, memakai mesin TypeScript
```

### Mengaktifkan mesin Rust/WASM

Perlu Rust dan `wasm-pack` (sekali saja):

```bash
rustup target add wasm32-unknown-unknown
cargo install wasm-pack
npm run build:wasm     # menghasilkan core/pkg
npm run dev            # lencana di header berubah menjadi "Rust · WASM"
```

### Build produksi

```bash
npm run build          # hasil di dist/, bisa di-host statis
npm run preview
```

## Tes

```bash
npm test               # TypeScript: 64 tes, termasuk paritas dengan kode asli v4
npm run test:rust      # Rust: 10 tes unit + 1 tes paritas
npm run fixtures       # buat ulang fixtures/parity.json dari kode asli v4
```

`fixtures/parity.json` berisi 60 kasus acak beserta hasil yang dihitung oleh fungsi asli di
`Rekon Enterprise v4.html`. Rust dan TypeScript sama-sama diuji terhadapnya, sehingga
ketiganya dijamin menghasilkan angka yang sama.

## Perbedaan dari v4

- Login, PIN, manajemen pengguna, dan log aktivitas **belum** dipindahkan. Peran dipilih
  lewat pemilih di header (Team Shift / Supervisor / Admin) dan aturan aksesnya sama.
- Pembaca Excel dibundel bersama aplikasi, tidak lagi dimuat dari internet.
- Data contoh memakai format waktu foto bulan/hari/tahun, sesuai yang dibaca mesin.
