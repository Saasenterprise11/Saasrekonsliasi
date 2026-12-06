# CHANGELOG

## 5.1.0 — 2026-12-07
- Desain ulang UI ke gaya enterprise yang datar: tanpa gradasi, bayangan, dan ikon dekoratif.
- Kerangka aplikasi: sidebar (≥1024px), bar atas + menu (tablet), bar atas + tab bawah (ponsel).
- Halaman Rekonsiliasi dipecah jadi tab: Daftar voucher (utama), Ringkasan, Rekap QAD.
- KPI jadi satu strip; filter tanggal/grup/shift berlaku di semua tab; aksi ekspor digabung di menu "Ekspor".
- Perbaikan: bayangan panel detail bocor saat tertutup; "0%" untuk persentase kecil kini "<1%".

## 5.0.0 — 2026-12-06
- Port `Rekon Enterprise v4.html` ke Rust (WASM) + TypeScript + Tailwind v4 + Vite.
- Mesin TypeScript cadangan; tes paritas terhadap kode asli v4 (60 kasus).
- Tema SaaS enterprise (navy/indigo), mode terang/gelap.
- Responsif ponsel/tablet: kartu voucher, area sentuh 44px, safe area.
- Publikasi GitHub Pages dari branch `gh-pages` (build statis).
- Belum dipindahkan dari v4: login/PIN, manajemen pengguna, log aktivitas.
