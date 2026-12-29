-- Ambil nama dari akun Google (full_name / name) untuk pengguna baru.
create or replace function public.forma_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m jsonb := new.raw_user_meta_data;
begin
  insert into public.profiles (user_id, display_name, timezone) values (
    new.id,
    coalesce(
      nullif(left(btrim(m->>'display_name'), 60), ''),
      nullif(left(btrim(m->>'full_name'), 60), ''),
      nullif(left(btrim(m->>'name'), 60), ''),
      'Atlet'),
    coalesce(nullif(m->>'timezone', ''), 'Asia/Jakarta'));
  insert into public.workout_preferences (user_id) values (new.id);
  return new;
end $$;
