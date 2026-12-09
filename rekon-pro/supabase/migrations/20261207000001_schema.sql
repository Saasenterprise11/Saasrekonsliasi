-- REKON Pro · migrasi 1/3 · SKEMA
-- Aman dijalankan sekali pada proyek Supabase baru (SQL Editor atau `supabase db push`).
-- Zona waktu bisnis: Asia/Jakarta (WIB). Semua kolom waktu disimpan timestamptz (UTC).

-- ───────────────────────────── Profil pengguna ─────────────────────────────
-- Satu baris per akun Supabase Auth. Akun baru NONAKTIF sampai admin mengaktifkan
-- dan menetapkan peran/grup (lihat docs/DEPLOY.md, bagian "Admin pertama").
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  nama       text        not null default '',
  role       text        not null default 'shift' check (role in ('shift', 'spv', 'admin')),
  grup       text                 check (grup in ('A', 'B', 'C', 'D')),
  aktif      boolean     not null default false,
  created_at timestamptz not null default now(),
  -- Team Shift yang aktif wajib punya grup (dipakai untuk membatasi data yang terlihat).
  constraint shift_aktif_wajib_grup check (role <> 'shift' or grup is not null or not aktif)
);
comment on table public.profiles is 'Peran & grup pengguna. role: shift | spv | admin. Hanya admin yang boleh mengubah (RPC admin_set_profile).';

-- ───────────────────────────── Riwayat impor ─────────────────────────────
create table public.import_batches (
  id     bigint generated always as identity primary key,
  jenis  text        not null check (jenis in ('voucher', 'foto', 'reset')),
  jumlah integer     not null default 0,
  oleh   uuid        references auth.users (id) on delete set null,
  waktu  timestamptz not null default now()
);
comment on table public.import_batches is 'Jejak audit: siapa mengimpor apa dan kapan.';

-- ───────────────────────────── Voucher (laporan WMS) ─────────────────────────────
create table public.vouchers (
  no         text primary key check (no ~ '^[0-9]{7}'),  -- kunci voucher: 7 angka (Voucher.k di aplikasi)
  tgl        date    not null,                             -- tanggal voucher (hari kerja)
  sh         text    not null,                             -- shift: '1' | '2' | '3'
  gr         text    not null,                             -- grup: A | B | C | D
  item       text    not null default '',
  mc         text    not null default '',                  -- mesin
  lo         text    not null default '',                  -- no lori
  pic        text    not null default '',
  qty        numeric not null check (qty >= 0),            -- Qty WMS
  batch_id   bigint  references public.import_batches (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index vouchers_tgl_sh_gr_idx on public.vouchers (tgl, sh, gr);
create index vouchers_gr_tgl_idx    on public.vouchers (gr, tgl);

-- ───────────────────────────── Foto Counthings (rekap Sheet) ─────────────────────────────
create table public.photos (
  id         bigint generated always as identity primary key,
  n          text    not null,              -- nama foto (diawali no voucher 7 angka)
  c          numeric,                       -- Total Count; null = OCR gagal
  t          text    not null default '',   -- waktu foto mentah (format di Sheet bervariasi; dibaca mesin rekon)
  batch_id   bigint  references public.import_batches (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (n, t)
);
create index photos_n_idx on public.photos (n);

-- ───────────────────────────── Catatan & status "sudah dicek" per voucher ─────────────────────────────
create table public.voucher_notes (
  voucher_no text primary key,              -- tanpa FK: foto tanpa voucher juga bisa dicatat
  note       text    not null default '',
  done       boolean not null default false,
  noted_by   uuid    references auth.users (id) on delete set null,
  noted_at   timestamptz,
  done_by    uuid    references auth.users (id) on delete set null,
  done_at    timestamptz
);

-- ───────────────────────────── Qty QAD per shift ─────────────────────────────
create table public.qad_entries (
  tgl        date    not null,
  sh         text    not null,
  gr         text    not null,
  qty        numeric not null check (qty >= 0),
  filled_by  uuid    references auth.users (id) on delete set null,
  filled_at  timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tgl, sh, gr)
);
