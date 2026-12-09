-- Uji aturan akses (RLS, RPC, trigger). Jalankan: tools/test-db.sh   (gagal = psql keluar dengan kode ≠ 0)
\set ON_ERROR_STOP on
begin;
create temp table ids (nama text primary key, id uuid);
grant all on ids to anon, authenticated;
insert into auth.users (email) select x || '@t.id' from unnest(array['admin','spv','shiftA','shiftB','baru']) x;
insert into ids select split_part(email, '@', 1), id from auth.users;
update public.profiles set aktif = true, role = 'admin' where id = (select id from ids where nama = 'admin');
update public.profiles set aktif = true, role = 'spv'   where id = (select id from ids where nama = 'spv');
update public.profiles set aktif = true, role = 'shift', grup = 'A' where id = (select id from ids where nama = 'shiftA');
update public.profiles set aktif = true, role = 'shift', grup = 'B' where id = (select id from ids where nama = 'shiftB');
-- 'baru' dibiarkan nonaktif (default akun baru)

create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce((select id::text from ids where nama = p), ''), true); end $$;
create function pg_temp.fails(p_sql text, p_expect text default null) returns boolean language plpgsql as $$
begin execute p_sql; return false;
exception when others then return p_expect is null or sqlerrm ilike '%' || p_expect || '%' or sqlstate = p_expect; end $$;
grant execute on function pg_temp.as_user(text), pg_temp.fails(text, text) to anon, authenticated;

create temp table w as select tgl, sh from public.current_shift();   -- shift berjalan (WIB)
grant select on w to anon, authenticated;

-- 1. Profil akun baru otomatis, nonaktif
do $$ begin assert (select aktif from public.profiles where id = (select id from ids where nama = 'baru')) = false, 'akun baru harus nonaktif'; end $$;

-- 2. Impor oleh Team Shift (semua grup), lihat hanya miliknya
set local role authenticated; select pg_temp.as_user('shiftA');
do $$ declare n int; t date := (select tgl from w); begin
  n := public.upsert_vouchers(jsonb_build_array(
    jsonb_build_object('no','4000001','tgl',t,'sh','1','gr','A','qty',10),
    jsonb_build_object('no','4000002','tgl',t,'sh','1','gr','B','qty',20),
    jsonb_build_object('no','4000003','tgl',t - 1,'sh','1','gr','A','qty',30),
    jsonb_build_object('no','4000004','tgl',t + 1,'sh','1','gr','A','qty',40),   -- belum berjalan: tidak boleh terlihat Shift
    jsonb_build_object('no','4000001','tgl',t,'sh','1','gr','A','qty',11)));   -- duplikat dalam satu paket → baris terakhir
  assert n = 4, 'impor shift harus 4 voucher unik, dapat ' || n;
  assert (select count(*) from public.vouchers) = 2, 'shiftA melihat grup A sampai hari ini (kemarin + hari ini), bukan hari mendatang';
  assert (select qty from public.vouchers where no = '4000001') = 11, 'upsert harus memakai nilai terakhir';
  assert pg_temp.fails($q$insert into public.vouchers (no,tgl,sh,gr,qty) values ('4999999', current_date,'1','A',1)$q$), 'INSERT langsung ke vouchers harus ditolak';
  assert pg_temp.fails($q$update public.vouchers set qty = 0$q$), 'UPDATE langsung harus ditolak';
  assert pg_temp.fails($q$delete from public.vouchers$q$), 'DELETE langsung harus ditolak';
  assert public.upsert_photos(jsonb_build_array(jsonb_build_object('n','4000001','c',11,'t','x'), jsonb_build_object('n','4000001 _','c',null,'t','y'))) = 2, 'impor foto';
end $$;
select pg_temp.as_user('shiftB');
do $$ begin assert (select count(*) from public.vouchers) = 1 and (select gr from public.vouchers) = 'B', 'shiftB hanya grup B'; end $$;
select pg_temp.as_user('spv');
do $$ begin assert (select count(*) from public.vouchers) = 4, 'spv melihat semua'; assert (select count(*) from public.import_batches) = 2, 'spv melihat audit impor'; end $$;
select pg_temp.as_user('shiftA');
do $$ begin assert (select count(*) from public.import_batches) = 0, 'shift tidak melihat audit impor'; end $$;

-- 3. Akun nonaktif & anon tidak punya akses
select pg_temp.as_user('baru');
do $$ begin
  assert (select count(*) from public.vouchers) = 0, 'nonaktif tidak melihat data';
  assert pg_temp.fails($q$select public.upsert_vouchers('[]'::jsonb)$q$, '42501'), 'nonaktif tidak boleh impor';
end $$;
reset role; set local role anon; select pg_temp.as_user('');
do $$ begin assert pg_temp.fails($q$select count(*) from public.vouchers$q$, 'permission denied'), 'anon tidak boleh membaca'; end $$;

-- 4. Catatan: hanya voucher yang terlihat
reset role; set local role authenticated; select pg_temp.as_user('shiftA');
do $$ begin
  insert into public.voucher_notes (voucher_no, note) values ('4000001', 'foto diulang');
  assert (select noted_by from public.voucher_notes where voucher_no = '4000001') = (select id from ids where nama = 'shiftA'), 'noted_by harus terisi';
  assert pg_temp.fails($q$insert into public.voucher_notes (voucher_no, note) values ('4000002', 'bukan milik A')$q$), 'catatan voucher grup lain harus ditolak';
  update public.voucher_notes set done = true where voucher_no = '4000001';
  assert (select done_by from public.voucher_notes where voucher_no = '4000001') is not null, 'done_by harus terisi';
end $$;
select pg_temp.as_user('shiftB');
do $$ begin assert (select count(*) from public.voucher_notes) = 0, 'shiftB tidak melihat catatan grup A'; end $$;

-- 5. QAD: aturan kunci
select pg_temp.as_user('shiftA');
do $$ declare t date := (select tgl from w); s text := (select sh from w); begin
  insert into public.qad_entries (tgl, sh, gr, qty) values (t, s, 'A', 100);                       -- shift berjalan
  update public.qad_entries set qty = 101 where tgl = t and sh = s and gr = 'A';                   -- boleh ubah selama berjalan
  assert (select qty from public.qad_entries where tgl = t and sh = s and gr = 'A') = 101, 'ubah QAD shift berjalan';
  insert into public.qad_entries (tgl, sh, gr, qty) values (t - 1, '1', 'A', 50);                  -- lupa diisi: boleh
  assert pg_temp.fails(format($q$update public.qad_entries set qty = 1 where tgl = %L and sh = '1' and gr = 'A'$q$, t - 1), 'terkunci'), 'shift lampau terisi harus terkunci';
  assert pg_temp.fails(format($q$insert into public.qad_entries (tgl, sh, gr, qty) values (%L, '3', 'A', 1)$q$, t + 1), 'belum berjalan'), 'shift mendatang ditolak';
  assert pg_temp.fails($q$insert into public.qad_entries (tgl, sh, gr, qty) values (current_date, '1', 'B', 1)$q$), 'QAD grup lain ditolak';
  assert pg_temp.fails($q$delete from public.qad_entries$q$) or (select count(*) from public.qad_entries) = 2, 'shift tidak boleh menghapus QAD';
end $$;
select pg_temp.as_user('shiftB');
do $$ begin assert (select count(*) from public.qad_entries) = 0, 'shiftB tidak melihat QAD grup A'; end $$;
select pg_temp.as_user('spv');
do $$ declare t date := (select tgl from w); begin
  update public.qad_entries set qty = 55 where tgl = t - 1 and sh = '1' and gr = 'A';
  assert (select qty from public.qad_entries where tgl = t - 1 and sh = '1') = 55, 'spv boleh koreksi shift lampau';
end $$;

-- 6. Profil & admin
select pg_temp.as_user('shiftA');
do $$ begin
  assert pg_temp.fails($q$update public.profiles set role = 'admin'$q$, 'permission denied'), 'user tidak boleh mengubah peran sendiri';
  update public.profiles set nama = 'Budi' where id = auth.uid();
  assert (select nama from public.profiles where id = auth.uid()) = 'Budi', 'user boleh ubah nama';
  assert pg_temp.fails($q$select public.admin_set_profile(auth.uid(), 'admin', null, true)$q$, '42501'), 'non-admin tidak boleh admin_set_profile';
  assert pg_temp.fails($q$select public.reset_data()$q$, '42501'), 'non-admin tidak boleh reset';
end $$;
select pg_temp.as_user('admin');
do $$ declare b uuid := (select id from ids where nama = 'baru'); begin
  perform public.admin_set_profile(b, 'shift', 'C', true, 'Siti');
  assert (select aktif and grup = 'C' and nama = 'Siti' from public.profiles where id = b), 'admin mengaktifkan akun';
  assert pg_temp.fails($q$select public.admin_set_profile(auth.uid(), 'spv', null, true)$q$, '42501'), 'admin tidak boleh menurunkan diri';
  perform public.reset_data();
  assert (select count(*) from public.vouchers) = 0 and (select count(*) from public.photos) = 0, 'reset menghapus voucher & foto';
  assert (select count(*) from public.voucher_notes) = 1 and (select count(*) from public.qad_entries) = 2, 'reset tidak menghapus catatan & QAD';
end $$;
reset role;
-- 7. Shift berjalan: pemetaan jam WIB (sama dengan domain.ts)
do $$ begin
  assert (select (tgl, sh) from public.current_shift('2026-12-04 03:00:00+00')) = ('2026-12-04'::date, '1'::text), '10.00 WIB = shift 1';
  assert (select (tgl, sh) from public.current_shift('2026-12-04 09:00:00+00')) = ('2026-12-04'::date, '2'::text), '16.00 WIB = shift 2';
  assert (select (tgl, sh) from public.current_shift('2026-12-04 17:30:00+00')) = ('2026-12-04'::date, '3'::text), '00.30 WIB = shift 3 hari kerja kemarin';
  assert (select (tgl, sh) from public.current_shift('2026-12-04 16:30:00+00')) = ('2026-12-04'::date, '3'::text), '23.30 WIB = shift 3';
  assert (select (tgl, sh) from public.current_shift('2026-12-04 23:59:00+00')) = ('2026-12-04'::date, '3'::text), '06.59 WIB masih shift 3 hari kerja kemarin';
  assert (select (tgl, sh) from public.current_shift('2026-12-05 00:00:00+00')) = ('2026-12-05'::date, '1'::text), '07.00 WIB = shift 1 hari baru';
end $$;
rollback;
\echo 'SEMUA UJI DATABASE LOLOS'
