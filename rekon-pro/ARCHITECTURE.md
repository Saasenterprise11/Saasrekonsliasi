# ARCHITECTURE

## Saat ini (v5.0.0) — implemented
Aplikasi statis 100% di browser. Tanpa backend, tanpa akun nyata.

```
Excel/CSV/tempel ─► ingest.ts ─► Engine (Rust/WASM | TypeScript) ─► domain.ts ─► ui/views.ts
                                      ▲ interface sama: src/engine/types.ts
localStorage: rkv1 (data), rkv.notes, rkv.qad, rkp.me, rkp.md
```

| Modul | Tanggung jawab |
|---|---|
| `core/` (Rust) | `vkey`, foto ganda, status, peringatan data. Dikompilasi ke WASM (`wasm-pack`). |
| `src/engine/ts-engine.ts` | Padanan TypeScript, dipakai otomatis bila `core/pkg` tidak ada. |
| `src/domain.ts` | Cakupan peran, filter, KPI, rekap, ekspor. Murni, tanpa DOM. |
| `src/ingest.ts` | Deteksi kolom, validasi, pesan galat. File ditolak tidak menimpa data. |
| `src/state.ts` | State + persistensi. `src/ui/` render HTML (Tailwind v4). |

**Jaminan kebenaran:** `fixtures/parity.json` (60 kasus acak) dihitung oleh kode asli v4
(`tools/gen-fixtures.mjs`); Rust dan TypeScript diuji terhadapnya.

Keterbatasan: data per perangkat, peran hanya pemilih di header (bukan keamanan),
tidak ada sinkronisasi antar pengguna.

## Target SaaS — PLANNED (belum dibangun)
Prinsip: tanpa server sendiri. SPA Vite di Vercel + Supabase. Rust tetap WASM di klien.

```
Browser (SPA + WASM) ──HTTPS──► Supabase: Auth (JWT) · Postgres + RLS · Storage
Vercel: hosting statis + env publik (URL, anon key). Service-role key TIDAK pernah ke klien.
```

Model data (semua tabel ber-`org_id`, RLS: `org_id` ∈ keanggotaan `auth.uid()`):
`orgs`, `memberships(user_id, org_id, role: admin|spv|shift, grp)`, `import_batches`,
`vouchers`, `photos`, `notes`, `qad`, `audit_log`.
Akses per peran di RLS: shift hanya baris `gr = memberships.grp`; hanya spv/admin boleh
menulis `qad` dan menandai "dicek"; `audit_log` append-only.
Impor: parse di klien → kirim batch terstruktur → `vouchers`/`photos` (insert massal via RPC).
Rekonsiliasi tetap dihitung di klien (cepat, tanpa biaya server); hasil tidak disimpan.
Edge Function hanya bila ada kebutuhan server-side nyata (mis. undangan pengguna).
