# CHANGELOG

## 5.0.0 — 2026-12-06
- Port `Rekon Enterprise v4.html` ke Rust (WASM) + TypeScript + Tailwind v4 + Vite.
- Mesin TypeScript cadangan; tes paritas terhadap kode asli v4 (60 kasus).
- Tema SaaS enterprise (navy/indigo), mode terang/gelap.
- Responsif ponsel/tablet: kartu voucher, area sentuh 44px, safe area.
- Publikasi GitHub Pages dari branch `gh-pages` (build statis).
- Belum dipindahkan dari v4: login/PIN, manajemen pengguna, log aktivitas.

## UI/UX premium (2026-12-06)
- Navigasi bawah (bottom nav) di ponsel; menu atas hanya di tablet/desktop; header ringkas satu baris.
- Detail voucher menjadi bottom sheet di ponsel, panel samping di tablet/desktop.
- Skeleton saat aplikasi dimuat, spinner saat membaca file, toast tidak lagi menimpa tombol aksi.
- Tipografi lebih ringkas (judul halaman dan angka KPI); batang grafik 40px di layar sentuh.
- Uji responsif 390/820/1366px: `python3 rekon-pro/tools/e2e-responsive.py` (butuh `vite --port 5199` + Playwright).
