-- Koreksi dan hapus riwayat latihan. Keduanya aman diulang, jadi tidak perlu mutation_ledger.
create or replace function public.forma_edit_session(p_id uuid, p_sets jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.workout_sessions w where w.id = p_id and w.owner_id = auth.uid() for update)
  then raise exception 'FORMA:not_found:Sesi tidak ditemukan.'; end if;
  delete from public.sets s where s.session_id = p_id
    and s.id not in (select (x->>'id')::uuid from pg_catalog.jsonb_array_elements(p_sets) x);
  -- Hanya angka yang bisa diubah; aturan rentang dijaga oleh check constraint tabel.
  update public.sets s set reps = x.reps, load_kg = x.load_kg, duration_s = x.duration_s, distance_m = x.distance_m
  from pg_catalog.jsonb_to_recordset(p_sets) as x(id uuid, reps int, load_kg numeric, duration_s int, distance_m int)
  where s.id = x.id and s.session_id = p_id;
  if not exists (select 1 from public.sets s where s.session_id = p_id)
  then raise exception 'FORMA:invalid:Centang minimal satu set.'; end if;
end $$;

create or replace function public.forma_delete_session(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_sched uuid;
begin
  if auth.uid() is null then raise exception 'FORMA:auth:Silakan masuk lagi.'; end if;
  delete from public.workout_sessions w where w.id = p_id and w.owner_id = auth.uid() returning w.schedule_id into v_sched;
  -- Jadwal yang tidak lagi punya sesi selesai kembali menjadi terjadwal.
  update public.schedules s set status = 'planned' where s.id = v_sched and s.status = 'completed'
    and not exists (select 1 from public.workout_sessions w where w.schedule_id = s.id and w.status = 'completed');
end $$;

revoke all on function public.forma_edit_session(uuid, jsonb), public.forma_delete_session(uuid) from public, anon;
grant execute on function public.forma_edit_session(uuid, jsonb), public.forma_delete_session(uuid) to authenticated;
