-- REKON Pro · migrasi 2/3 · FUNGSI, RPC, TRIGGER

-- ───────────────────────────── Shift berjalan (sama dengan domain.ts: currentShift) ─────────────────────────────
-- Shift 1: 07.00–15.00 · Shift 2: 15.00–23.00 · Shift 3: 23.00–07.00 (WIB).
-- Dini hari sebelum 07.00 masih shift 3 milik HARI KERJA kemarin.
create function public.current_shift(p_now timestamptz default now())
returns table (tgl date, sh text)
language sql stable
as $$
  select case when extract(hour from t) < 7 then (t::date - 1) else t::date end,
         case when extract(hour from t) >= 23 or extract(hour from t) < 7 then '3'
              when extract(hour from t) >= 15 then '2'
              else '1' end
  from (select p_now at time zone 'Asia/Jakarta' as t) w
$$;

create function public.shift_day(p_now timestamptz default now())
returns date language sql stable as $$ select tgl from public.current_shift(p_now) $$;

-- ───────────────────────────── Peran pengguna saat ini ─────────────────────────────
-- SECURITY DEFINER agar bisa membaca profiles tanpa memicu RLS berulang. Hanya akun AKTIF yang punya peran.
create function public.my_role() returns text
language sql stable security definer set search_path = public
as $$ select role from public.profiles where id = auth.uid() and aktif $$;

create function public.my_group() returns text
language sql stable security definer set search_path = public
as $$ select grup from public.profiles where id = auth.uid() and aktif $$;

-- ───────────────────────────── Profil otomatis untuk akun baru ─────────────────────────────
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, nama)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'nama', ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────────── RPC impor (semua peran aktif boleh) ─────────────────────────────
-- Impor lewat RPC, bukan INSERT langsung: Team Shift mengimpor laporan WMS LENGKAP (semua grup)
-- tetapi hanya boleh MELIHAT bagiannya sendiri, sehingga upsert harus berjalan dengan hak fungsi.
-- Kirim dalam potongan ≤ 5.000 baris per panggilan.
create function public.upsert_vouchers(p_rows jsonb) returns integer
language plpgsql security definer set search_path = public
as $$
declare v_batch bigint; v_n integer;
begin
  if public.my_role() is null then raise exception 'tidak diizinkan' using errcode = '42501'; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'p_rows harus array JSON' using errcode = '22023'; end if;

  insert into public.import_batches (jenis, jumlah, oleh) values ('voucher', jsonb_array_length(p_rows), auth.uid())
  returning id into v_batch;

  insert into public.vouchers (no, tgl, sh, gr, item, mc, lo, pic, qty, batch_id, updated_at)
  select distinct on (e.j ->> 'no')
         e.j ->> 'no', (e.j ->> 'tgl')::date, e.j ->> 'sh', e.j ->> 'gr',
         coalesce(e.j ->> 'item', ''), coalesce(e.j ->> 'mc', ''), coalesce(e.j ->> 'lo', ''), coalesce(e.j ->> 'pic', ''),
         (e.j ->> 'qty')::numeric, v_batch, now()
  from jsonb_array_elements(p_rows) with ordinality as e (j, ord)
  order by e.j ->> 'no', e.ord desc          -- duplikat dalam satu paket: baris TERAKHIR yang dipakai
  on conflict (no) do update set
    tgl = excluded.tgl, sh = excluded.sh, gr = excluded.gr, item = excluded.item, mc = excluded.mc,
    lo = excluded.lo, pic = excluded.pic, qty = excluded.qty, batch_id = excluded.batch_id, updated_at = now();
  get diagnostics v_n = row_count;

  update public.import_batches set jumlah = v_n where id = v_batch;
  return v_n;
end $$;

create function public.upsert_photos(p_rows jsonb) returns integer
language plpgsql security definer set search_path = public
as $$
declare v_batch bigint; v_n integer;
begin
  if public.my_role() is null then raise exception 'tidak diizinkan' using errcode = '42501'; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'p_rows harus array JSON' using errcode = '22023'; end if;

  insert into public.import_batches (jenis, jumlah, oleh) values ('foto', jsonb_array_length(p_rows), auth.uid())
  returning id into v_batch;

  insert into public.photos (n, c, t, batch_id)
  select distinct on (e.j ->> 'n', coalesce(e.j ->> 't', ''))
         e.j ->> 'n', (e.j ->> 'c')::numeric, coalesce(e.j ->> 't', ''), v_batch
  from jsonb_array_elements(p_rows) with ordinality as e (j, ord)
  order by e.j ->> 'n', coalesce(e.j ->> 't', ''), e.ord desc
  on conflict (n, t) do update set c = excluded.c, batch_id = excluded.batch_id;
  get diagnostics v_n = row_count;

  update public.import_batches set jumlah = v_n where id = v_batch;
  return v_n;
end $$;

-- Hapus semua voucher & foto (catatan dan QAD tetap). Hanya admin.
create function public.reset_data() returns void
language plpgsql security definer set search_path = public
as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'hanya admin' using errcode = '42501'; end if;
  delete from public.vouchers;
  delete from public.photos;
  insert into public.import_batches (jenis, jumlah, oleh) values ('reset', 0, auth.uid());
end $$;

-- Kelola pengguna. Hanya admin; admin tidak bisa menurunkan/menonaktifkan dirinya sendiri (cegah terkunci).
create function public.admin_set_profile(p_id uuid, p_role text, p_grup text, p_aktif boolean, p_nama text default null)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'hanya admin' using errcode = '42501'; end if;
  if p_id = auth.uid() and (p_role <> 'admin' or not p_aktif) then
    raise exception 'admin tidak boleh menurunkan atau menonaktifkan dirinya sendiri' using errcode = '42501';
  end if;
  update public.profiles
     set role = p_role, grup = p_grup, aktif = p_aktif, nama = coalesce(p_nama, nama)
   where id = p_id;
  if not found then raise exception 'pengguna tidak ditemukan' using errcode = 'P0002'; end if;
end $$;

-- ───────────────────────────── Trigger: cap waktu & pelaku catatan ─────────────────────────────
create function public.notes_stamp() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.note is distinct from old.note then
    new.noted_by := auth.uid(); new.noted_at := now();
  end if;
  if (tg_op = 'INSERT' and new.done) or (tg_op = 'UPDATE' and new.done is distinct from old.done) then
    new.done_by := case when new.done then auth.uid() end;
    new.done_at := case when new.done then now() end;
  end if;
  return new;
end $$;
create trigger voucher_notes_stamp before insert or update on public.voucher_notes
  for each row execute function public.notes_stamp();

-- ───────────────────────────── Trigger: aturan kunci QAD untuk Team Shift ─────────────────────────────
--  • Shift berjalan: boleh isi dan ubah.
--  • Shift lampau yang LUPA diisi: boleh diisi (lewat Riwayat).
--  • Shift lampau yang sudah terisi: terkunci. Shift yang belum berjalan: ditolak.
--  • Supervisor/Admin: bebas koreksi.
create function public.qad_guard() returns trigger
language plpgsql as $$
declare c record; r text := public.my_role();
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then new.filled_by := auth.uid(); end if;
  if r is distinct from 'shift' then return new; end if;

  select * into c from public.current_shift();
  if new.tgl > c.tgl or (new.tgl = c.tgl and new.sh > c.sh) then
    raise exception 'shift % (%) belum berjalan', new.sh, new.tgl using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if (new.tgl, new.sh, new.gr) is distinct from (old.tgl, old.sh, old.gr) then
      raise exception 'kunci QAD tidak boleh dipindah' using errcode = '42501';
    end if;
    if not (old.tgl = c.tgl and old.sh = c.sh) then
      raise exception 'QAD shift lampau yang sudah terisi terkunci' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger qad_entries_guard before insert or update on public.qad_entries
  for each row execute function public.qad_guard();
