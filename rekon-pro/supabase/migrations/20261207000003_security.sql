-- REKON Pro · migrasi 3/3 · KEAMANAN (RLS, hak akses, realtime)
-- Prinsip: tanpa login = tanpa akses. Penulisan voucher/foto hanya lewat RPC.
-- Team Shift hanya MELIHAT voucher grupnya sendiri, sampai hari kerja berjalan (tidak melewatinya).
-- Aplikasi menampilkan tanggal terbaru lalu; tanggal lain boleh dipilih (lihat LOGIC.txt.md, bagian Cakupan).

alter table public.profiles       enable row level security;
alter table public.import_batches enable row level security;
alter table public.vouchers       enable row level security;
alter table public.photos         enable row level security;
alter table public.voucher_notes  enable row level security;
alter table public.qad_entries    enable row level security;

-- Cabut hak bawaan Supabase (anon/authenticated mendapat ALL pada tabel baru), lalu beri hanya yang perlu.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant select on public.profiles, public.import_batches, public.vouchers, public.photos,
               public.voucher_notes, public.qad_entries to authenticated;
grant insert, update, delete on public.voucher_notes, public.qad_entries to authenticated;
grant update (nama) on public.profiles to authenticated;      -- peran/grup/aktif hanya via admin_set_profile

grant execute on function
  public.current_shift(timestamptz), public.shift_day(timestamptz), public.my_role(), public.my_group(),
  public.upsert_vouchers(jsonb), public.upsert_photos(jsonb), public.reset_data(),
  public.admin_set_profile(uuid, text, text, boolean, text)
to authenticated;

-- ───────────── profiles ─────────────
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or (select public.my_role()) = 'admin');
create policy profiles_update_nama on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ───────────── import_batches (audit) ─────────────
create policy batches_select on public.import_batches for select to authenticated
  using ((select public.my_role()) in ('spv', 'admin'));

-- ───────────── vouchers ─────────────
create policy vouchers_select on public.vouchers for select to authenticated
  using (
    (select public.my_role()) in ('spv', 'admin')
    or ((select public.my_role()) = 'shift'
        and gr  = (select public.my_group())
        and tgl <= (select public.shift_day()))
  );

-- ───────────── photos (tidak berisi data per-grup) ─────────────
create policy photos_select on public.photos for select to authenticated
  using ((select public.my_role()) is not null);

-- ───────────── voucher_notes ─────────────
-- Shift hanya menyentuh catatan voucher yang bisa ia lihat (subquery ikut terkena RLS vouchers).
create policy notes_select on public.voucher_notes for select to authenticated
  using ((select public.my_role()) in ('spv', 'admin')
         or exists (select 1 from public.vouchers v where v.no = voucher_notes.voucher_no));
create policy notes_insert on public.voucher_notes for insert to authenticated
  with check ((select public.my_role()) in ('spv', 'admin')
              or exists (select 1 from public.vouchers v where v.no = voucher_notes.voucher_no));
create policy notes_update on public.voucher_notes for update to authenticated
  using ((select public.my_role()) in ('spv', 'admin')
         or exists (select 1 from public.vouchers v where v.no = voucher_notes.voucher_no))
  with check ((select public.my_role()) in ('spv', 'admin')
              or exists (select 1 from public.vouchers v where v.no = voucher_notes.voucher_no));
create policy notes_delete on public.voucher_notes for delete to authenticated
  using ((select public.my_role()) in ('spv', 'admin'));

-- ───────────── qad_entries (aturan kunci per shift ada di trigger qad_guard) ─────────────
create policy qad_select on public.qad_entries for select to authenticated
  using ((select public.my_role()) in ('spv', 'admin')
         or ((select public.my_role()) = 'shift' and gr = (select public.my_group())));
create policy qad_insert on public.qad_entries for insert to authenticated
  with check ((select public.my_role()) in ('spv', 'admin')
              or ((select public.my_role()) = 'shift' and gr = (select public.my_group())));
create policy qad_update on public.qad_entries for update to authenticated
  using ((select public.my_role()) in ('spv', 'admin')
         or ((select public.my_role()) = 'shift' and gr = (select public.my_group())))
  with check ((select public.my_role()) in ('spv', 'admin')
              or ((select public.my_role()) = 'shift' and gr = (select public.my_group())));
create policy qad_delete on public.qad_entries for delete to authenticated
  using ((select public.my_role()) in ('spv', 'admin'));

-- ───────────── Realtime (Supabase menerapkan RLS pada perubahan yang disiarkan) ─────────────
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.vouchers, public.photos, public.voucher_notes, public.qad_entries;
  end if;
end $$;
