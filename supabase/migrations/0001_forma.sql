-- FORMA: skema, RLS, dan RPC. Jalankan sekali di Supabase SQL Editor.
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  timezone text not null default 'Asia/Jakarta',
  theme text not null default 'dark' check (theme in ('light','dark','system')),
  weight_unit text not null default 'kg' check (weight_unit in ('kg','lb')),
  distance_unit text not null default 'km' check (distance_unit in ('km','mile'))
);
create table public.workout_preferences (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  weekly_target_count int not null default 3 check (weekly_target_count between 1 and 14),
  default_rest_seconds int not null default 90 check (default_rest_seconds between 0 and 900)
);
create table public.exercises (
  id uuid primary key,
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  muscle text not null check (muscle in ('Dada','Punggung','Kaki','Bahu','Lengan','Inti','Kardio')),
  metric_kind text not null check (metric_kind in ('reps_load','duration')),
  revision int not null default 1 check (revision > 0 and revision < 2147483647),
  archived boolean not null default false
);
create table public.routines (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  archived boolean not null default false
);
create table public.routine_exercises (
  id uuid primary key,
  routine_id uuid not null references public.routines(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  position int not null,
  planned_sets int not null check (planned_sets between 1 and 20),
  rest_seconds int not null check (rest_seconds between 0 and 900),
  origin text not null check (origin in ('global','custom'))
);
create table public.schedules (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  routine_id uuid not null references public.routines(id) on delete cascade,
  date date not null,
  time time,
  timezone text not null,
  status text not null default 'planned' check (status in ('planned','completed','cancelled'))
);
create table public.workout_sessions (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  schedule_id uuid references public.schedules(id) on delete set null,
  title text not null check (char_length(title) between 1 and 60),
  status text not null check (status in ('completed','abandoned')),
  started_at timestamptz not null,
  ended_at timestamptz not null
);
create table public.sets (
  id uuid primary key,
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id uuid not null,               -- tanpa FK: histori berdiri sendiri (snapshot)
  exercise_name text not null,
  muscle text not null,
  metric_kind text not null check (metric_kind in ('reps_load','duration')),
  position int not null,
  reps int check (reps between 1 and 1000),
  load_kg numeric(8,3) check (load_kg between 0 and 2000),
  duration_s int check (duration_s between 1 and 86400),
  distance_m int check (distance_m >= 0),
  volume_kg numeric generated always as (coalesce(reps * load_kg, 0)) stored,
  check ((metric_kind = 'reps_load' and reps is not null and load_kg is not null and duration_s is null)
      or (metric_kind = 'duration' and duration_s is not null and reps is null and load_kg is null))
);
create table public.mutation_ledger (
  owner_id uuid not null references auth.users(id) on delete cascade,
  mutation_id uuid not null,
  operation text not null,
  fingerprint text not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, mutation_id)
);

create index on public.exercises (owner_id);
create index on public.routines (owner_id);
create index on public.routine_exercises (routine_id);
create index on public.schedules (owner_id, date);
create index on public.workout_sessions (owner_id, started_at);
create index on public.sets (session_id);

-- Isolasi data: klien hanya boleh membaca miliknya; semua tulis lewat RPC.
alter table public.profiles enable row level security;
alter table public.workout_preferences enable row level security;
alter table public.exercises enable row level security;
alter table public.routines enable row level security;
alter table public.routine_exercises enable row level security;
alter table public.schedules enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.sets enable row level security;
alter table public.mutation_ledger enable row level security;

create policy own_read on public.profiles for select using (user_id = auth.uid());
create policy own_read on public.workout_preferences for select using (user_id = auth.uid());
create policy own_read on public.exercises for select using (owner_id is null or owner_id = auth.uid());
create policy own_read on public.routines for select using (owner_id = auth.uid());
create policy own_read on public.routine_exercises for select using (exists (select 1 from public.routines r where r.id = routine_id and r.owner_id = auth.uid()));
create policy own_read on public.schedules for select using (owner_id = auth.uid());
create policy own_read on public.workout_sessions for select using (owner_id = auth.uid());
create policy own_read on public.sets for select using (exists (select 1 from public.workout_sessions w where w.id = session_id and w.owner_id = auth.uid()));

revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.workout_preferences, public.exercises, public.routines,
  public.routine_exercises, public.schedules, public.workout_sessions, public.sets to authenticated;

create function public.forma_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, display_name, timezone) values (
    new.id,
    coalesce(nullif(left(btrim(new.raw_user_meta_data->>'display_name'), 60), ''), 'Atlet'),
    coalesce(nullif(new.raw_user_meta_data->>'timezone', ''), 'Asia/Jakarta'));
  insert into public.workout_preferences (user_id) values (new.id);
  return new;
end $$;
create trigger forma_on_signup after insert on auth.users for each row execute function public.forma_new_user();

create function public.forma_mutate(p_mutation_id uuid, p_op text, p_payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  fp text := pg_catalog.md5(p_op || p_payload::text);
  seen text;
  n int;
  v_id uuid := (p_payload->>'id')::uuid;
  ex public.exercises%rowtype;
  item jsonb;
  i int := 0;
  v_sched uuid;
begin
  if me is null then raise exception 'FORMA:auth:Silakan masuk lagi.'; end if;

  insert into public.mutation_ledger (owner_id, mutation_id, operation, fingerprint)
  values (me, p_mutation_id, p_op, fp) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then
    select l.fingerprint into seen from public.mutation_ledger l where l.owner_id = me and l.mutation_id = p_mutation_id;
    if seen is distinct from fp then raise exception 'FORMA:mutation_reuse:ID mutasi dipakai untuk data berbeda.'; end if;
    return; -- replay: sudah diterapkan
  end if;

  if p_op = 'save_exercise' then
    select * into ex from public.exercises e where e.id = v_id for update;
    if not found then
      insert into public.exercises (id, owner_id, name, muscle, metric_kind)
      values (v_id, me, btrim(p_payload->>'name'), p_payload->>'muscle', p_payload->>'metric_kind');
    else
      if ex.owner_id is distinct from me then raise exception 'FORMA:forbidden:Latihan ini tidak bisa diubah.'; end if;
      if ex.revision is distinct from (p_payload->>'expected_revision')::int then raise exception 'FORMA:conflict:Latihan sudah diubah di tempat lain.'; end if;
      if ex.metric_kind <> p_payload->>'metric_kind' then raise exception 'FORMA:invalid:Jenis metrik tidak bisa diubah.'; end if;
      update public.exercises set name = btrim(p_payload->>'name'), muscle = p_payload->>'muscle', revision = revision + 1 where id = v_id;
    end if;

  elsif p_op = 'archive_exercise' then
    update public.exercises set archived = true, revision = revision + 1
    where id = v_id and owner_id = me and revision = (p_payload->>'expected_revision')::int;
    if not found then raise exception 'FORMA:conflict:Latihan tidak bisa diarsipkan. Muat ulang.'; end if;

  elsif p_op = 'save_routine' then
    if pg_catalog.jsonb_array_length(p_payload->'items') not between 1 and 30 then raise exception 'FORMA:invalid:Rutinitas berisi 1–30 latihan.'; end if;
    insert into public.routines (id, owner_id, title) values (v_id, me, btrim(p_payload->>'title'))
    on conflict (id) do update set title = excluded.title where routines.owner_id = me;
    if not found then raise exception 'FORMA:forbidden:Rutinitas bukan milikmu.'; end if;
    for item in select * from pg_catalog.jsonb_array_elements(p_payload->'items') loop
      if not exists (select 1 from public.exercises e where e.id = (item->>'exercise_id')::uuid
          and (e.owner_id is null or e.owner_id = me)
          and (not e.archived or exists (select 1 from public.routine_exercises o where o.routine_id = v_id and o.exercise_id = e.id)))
      then raise exception 'FORMA:invalid:Ada latihan yang tidak tersedia.'; end if;
    end loop;
    delete from public.routine_exercises where routine_id = v_id;
    for item in select * from pg_catalog.jsonb_array_elements(p_payload->'items') loop
      insert into public.routine_exercises (id, routine_id, exercise_id, position, planned_sets, rest_seconds, origin)
      values ((item->>'id')::uuid, v_id, (item->>'exercise_id')::uuid, i, (item->>'planned_sets')::int, (item->>'rest_seconds')::int, item->>'origin');
      i := i + 1;
    end loop;

  elsif p_op = 'archive_routine' then
    update public.routines set archived = true where id = v_id and owner_id = me;
    if not found then raise exception 'FORMA:not_found:Rutinitas tidak ditemukan.'; end if;
    update public.schedules set status = 'cancelled' where routine_id = v_id and owner_id = me and status = 'planned';

  elsif p_op = 'save_schedule' then
    if not exists (select 1 from public.routines r where r.id = (p_payload->>'routine_id')::uuid and r.owner_id = me and not r.archived)
    then raise exception 'FORMA:invalid:Rutinitas tidak tersedia.'; end if;
    insert into public.schedules (id, owner_id, routine_id, date, time, timezone)
    values (v_id, me, (p_payload->>'routine_id')::uuid, (p_payload->>'date')::date, (p_payload->>'time')::time, p_payload->>'timezone');

  elsif p_op = 'cancel_schedule' then
    update public.schedules set status = 'cancelled' where id = v_id and owner_id = me and status = 'planned';
    if not found then raise exception 'FORMA:invalid:Hanya jadwal aktif yang bisa dibatalkan.'; end if;

  elsif p_op = 'save_session' then
    if exists (select 1 from public.workout_sessions w where w.id = v_id) then raise exception 'FORMA:already_saved:Sesi ini sudah tersimpan.'; end if;
    if p_payload->>'status' = 'completed' and pg_catalog.jsonb_array_length(p_payload->'sets') = 0
    then raise exception 'FORMA:invalid:Centang minimal satu set.'; end if;
    select s.id into v_sched from public.schedules s where s.id = (p_payload->>'schedule_id')::uuid and s.owner_id = me;
    insert into public.workout_sessions (id, owner_id, schedule_id, title, status, started_at, ended_at)
    values (v_id, me, v_sched, btrim(p_payload->>'title'), p_payload->>'status', (p_payload->>'started_at')::timestamptz, (p_payload->>'ended_at')::timestamptz);
    insert into public.sets (id, session_id, exercise_id, exercise_name, muscle, metric_kind, position, reps, load_kg, duration_s, distance_m)
    select x.id, v_id, x.exercise_id, x.exercise_name, x.muscle, x.metric_kind, x.position, x.reps, x.load_kg, x.duration_s, x.distance_m
    from pg_catalog.jsonb_to_recordset(p_payload->'sets') as x(id uuid, exercise_id uuid, exercise_name text, muscle text, metric_kind text,
      position int, reps int, load_kg numeric, duration_s int, distance_m int);
    if p_payload->>'status' = 'completed' then update public.schedules set status = 'completed' where id = v_sched; end if;

  elsif p_op = 'update_profile' then
    update public.profiles set
      display_name = coalesce(btrim(p_payload->>'display_name'), display_name),
      timezone = coalesce(p_payload->>'timezone', timezone),
      theme = coalesce(p_payload->>'theme', theme),
      weight_unit = coalesce(p_payload->>'weight_unit', weight_unit),
      distance_unit = coalesce(p_payload->>'distance_unit', distance_unit)
    where user_id = me;
    update public.workout_preferences set
      weekly_target_count = coalesce((p_payload->>'weekly_target_count')::int, weekly_target_count),
      default_rest_seconds = coalesce((p_payload->>'default_rest_seconds')::int, default_rest_seconds)
    where user_id = me;
  else
    raise exception 'FORMA:invalid:Operasi tidak dikenal.';
  end if;
end $$;

create function public.forma_delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'FORMA:auth:Silakan masuk lagi.'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.forma_new_user() from public, anon, authenticated;
revoke all on function public.forma_mutate(uuid, text, jsonb) from public, anon;
revoke all on function public.forma_delete_account() from public, anon;
grant execute on function public.forma_mutate(uuid, text, jsonb), public.forma_delete_account() to authenticated;

-- Latihan global
insert into public.exercises (id, name, muscle, metric_kind) values
  ('00000000-0000-4000-8000-000000000001', 'Bench Press', 'Dada', 'reps_load'),
  ('00000000-0000-4000-8000-000000000002', 'Incline Dumbbell Press', 'Dada', 'reps_load'),
  ('00000000-0000-4000-8000-000000000003', 'Cable Fly', 'Dada', 'reps_load'),
  ('00000000-0000-4000-8000-000000000004', 'Push Up', 'Dada', 'reps_load'),
  ('00000000-0000-4000-8000-000000000005', 'Deadlift', 'Punggung', 'reps_load'),
  ('00000000-0000-4000-8000-000000000006', 'Barbell Row', 'Punggung', 'reps_load'),
  ('00000000-0000-4000-8000-000000000007', 'Lat Pulldown', 'Punggung', 'reps_load'),
  ('00000000-0000-4000-8000-000000000008', 'Pull Up', 'Punggung', 'reps_load'),
  ('00000000-0000-4000-8000-000000000009', 'Back Squat', 'Kaki', 'reps_load'),
  ('00000000-0000-4000-8000-000000000010', 'Leg Press', 'Kaki', 'reps_load'),
  ('00000000-0000-4000-8000-000000000011', 'Romanian Deadlift', 'Kaki', 'reps_load'),
  ('00000000-0000-4000-8000-000000000012', 'Walking Lunge', 'Kaki', 'reps_load'),
  ('00000000-0000-4000-8000-000000000013', 'Calf Raise', 'Kaki', 'reps_load'),
  ('00000000-0000-4000-8000-000000000014', 'Overhead Press', 'Bahu', 'reps_load'),
  ('00000000-0000-4000-8000-000000000015', 'Lateral Raise', 'Bahu', 'reps_load'),
  ('00000000-0000-4000-8000-000000000016', 'Face Pull', 'Bahu', 'reps_load'),
  ('00000000-0000-4000-8000-000000000017', 'Barbell Curl', 'Lengan', 'reps_load'),
  ('00000000-0000-4000-8000-000000000018', 'Hammer Curl', 'Lengan', 'reps_load'),
  ('00000000-0000-4000-8000-000000000019', 'Triceps Pushdown', 'Lengan', 'reps_load'),
  ('00000000-0000-4000-8000-000000000020', 'Dips', 'Lengan', 'reps_load'),
  ('00000000-0000-4000-8000-000000000021', 'Plank', 'Inti', 'duration'),
  ('00000000-0000-4000-8000-000000000022', 'Hanging Leg Raise', 'Inti', 'reps_load'),
  ('00000000-0000-4000-8000-000000000023', 'Cable Crunch', 'Inti', 'reps_load'),
  ('00000000-0000-4000-8000-000000000024', 'Treadmill Run', 'Kardio', 'duration'),
  ('00000000-0000-4000-8000-000000000025', 'Rowing Machine', 'Kardio', 'duration'),
  ('00000000-0000-4000-8000-000000000026', 'Stationary Bike', 'Kardio', 'duration'),
  ('00000000-0000-4000-8000-000000000027', 'Jump Rope', 'Kardio', 'duration');
