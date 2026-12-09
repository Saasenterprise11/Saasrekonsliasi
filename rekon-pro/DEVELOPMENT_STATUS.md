# DEVELOPMENT STATUS (diperbarui 2026-12-06)

## Selesai & teruji
- UI v5.1: kerangka sidebar/bar atas/tab bawah, tab Daftar/Ringkasan/Rekap QAD (lihat CHANGELOG).
- Logika rekonsiliasi (Rust + TS) identik dengan v4. `npm test` 64 lulus, `cargo test` 11 lulus.
- UI lengkap: impor Excel/CSV/tempel, filter, KPI, rekap QAD, catatan, ekspor CSV/TSV, peran.
- E2E browser (Playwright) lulus: 26 pemeriksaan desktop, 20 ponsel/tablet (320/390/768/1024px). Skrip e2e belum ada di repo.

## Belum / diketahui
- **Rust/WASM belum pernah dikompilasi di sini** (sandbox tanpa target wasm32). Jalankan
  `npm run build:wasm` lalu cek lencana header "Rust · WASM".
- Situs `gh-pages` memakai mesin TypeScript. Publikasi manual: `npm run build`, push `dist/`.
- GitHub Pages harus diaktifkan di Settings → Pages (branch `gh-pages`, root).
- Tidak ada backend/auth/RLS: lihat "Target SaaS" di ARCHITECTURE.md.
- CI: belum aktif. Contoh workflow di `docs/ci.yml.example` (salin ke `.github/workflows/`; PAT butuh scope `workflow`).

## Langkah berikut (urutan)
1. Pilih proyek Supabase; buat skema + RLS (migrasi) + tes kebijakan.
2. Supabase Auth (email), tabel `memberships` menggantikan pemilih peran.
3. Impor ke Postgres + tarik data per organisasi; Storage untuk lampiran bila perlu.
4. Deploy Vercel (env publik saja) + CI/CD.
5. Pertahankan v4 dan fitur lama; tambahkan login/PIN-setara lewat Supabase Auth.

## Keamanan
Token GitHub pernah ditempel di chat: wajib dicabut. Jangan commit `.env` / service-role key.

- 5.2.0: UX operator mobile/tablet selesai (filter lipat, alasan cepat, isi QAD otomatis, dialog konfirmasi). Diuji: 64 unit, e2e desktop 26, mobile/tablet 20, operator 10.

## Pembaruan 2026-12-09
- Pencocokan: 7 angka dari depan nama foto = no voucher WMS (pembaca toleran dicabut).
- Sinkron Sheet: pemulihan nama kosong gviz per potongan ≤250 baris; peringatan "terbaca X dari Y" memakai "Total Foto" ringkasan sheet.
- `src/quality.ts`: pemeriksaan lanjutan (count 0, foto ganda berbeda, selisih ekstrem) + skor kualitas data.
- Uji nyata: 95 voucher WMS 08/12 (Shift 1 Grup B) vs rekap foto → 94 cocok, 1 selisih (4051682: 524 vs 525).
- Belum: build WASM Rust, CI (butuh token ber-izin workflow), tes e2e foto-nama (`tools/e2e-photo-names.py`) disesuaikan aturan 7 angka.
- Deploy: `main` (kode) + `gh-pages` (isi `rekon-pro/dist`).
