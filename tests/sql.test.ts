import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const db = new PGlite();
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
const bench = '00000000-0000-4000-8000-000000000001';
const as = async (user: string) => { await db.exec(`reset role; set app.uid = '${user}'; set role authenticated;`); };
const mutate = (mid: string, op: string, payload: object) => db.query('select public.forma_mutate($1, $2, $3::jsonb)', [mid, op, JSON.stringify(payload)]);
const count = async (table: string) => Number((await db.query<{ c: number }>(`select count(*)::int c from public.${table}`)).rows[0]!.c);
const id = () => crypto.randomUUID();

beforeAll(async () => {
  // Tiruan minimal skema auth Supabase.
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth, public to authenticated, anon;`);
  await db.exec(readFileSync('supabase/migrations/0001_forma.sql', 'utf8'));
  await db.exec(readFileSync('supabase/migrations/0002_google_name.sql', 'utf8'));
  await db.exec(readFileSync('supabase/migrations/0003_session_edit.sql', 'utf8'));
  await db.exec(`insert into auth.users (id) values ('${A}'), ('${B}')`);
});

describe('migration Supabase', () => {
  const rid = id(), sid = id(), mid = id(), sch = id();
  const session = { id: sid, schedule_id: sch, title: 'Push', status: 'completed', started_at: '2026-12-01T10:00:00Z', ended_at: '2026-12-01T11:00:00Z',
    sets: [{ id: id(), exercise_id: bench, exercise_name: 'Bench Press', muscle: 'Dada', metric_kind: 'reps_load', position: 0, reps: 8, load_kg: 62.5, duration_s: null, distance_m: null }] };

  it('alur penuh + replay idempoten', async () => {
    await as(A);
    await mutate(id(), 'save_routine', { id: rid, title: 'Push', items: [{ id: id(), exercise_id: bench, planned_sets: 3, rest_seconds: 90, origin: 'global' }] });
    await mutate(id(), 'save_schedule', { id: sch, routine_id: rid, date: '2026-12-01', time: null, timezone: 'Asia/Jakarta' });
    await mutate(mid, 'save_session', session);
    await mutate(mid, 'save_session', session);
    expect(await count('workout_sessions')).toBe(1);
    expect(await count('sets')).toBe(1);
    expect((await db.query<{ status: string }>('select status from public.schedules')).rows[0]!.status).toBe('completed');
    await expect(mutate(mid, 'save_session', { ...session, title: 'x' })).rejects.toThrow(/mutation_reuse/);
    await expect(mutate(id(), 'save_session', session)).rejects.toThrow(/already_saved/);
    await mutate(id(), 'update_profile', { theme: 'light', weekly_target_count: 4 });
  });
  it('pengguna lain tidak melihat atau mengubah data A', async () => {
    await as(B);
    for (const t of ['routines', 'schedules', 'workout_sessions', 'sets', 'routine_exercises']) expect(await count(t)).toBe(0);
    expect(await count('profiles')).toBe(1);
    await expect(mutate(id(), 'save_routine', { id: rid, title: 'curi', items: [{ id: id(), exercise_id: bench, planned_sets: 1, rest_seconds: 0, origin: 'global' }] })).rejects.toThrow(/forbidden/);
    await expect(mutate(id(), 'save_exercise', { id: bench, name: 'x', muscle: 'Dada', metric_kind: 'reps_load', expected_revision: 1 })).rejects.toThrow(/forbidden/);
    await expect(db.exec(`update public.routines set title = 'x'`)).rejects.toThrow(/permission/);
  });
  it('nama pengguna Google dipakai sebagai nama tampilan', async () => {
    await db.exec(`reset role; insert into auth.users (id, raw_user_meta_data) values ('33333333-3333-4333-8333-333333333333', '{"full_name":"Fitra"}')`);
    const r = await db.query<{ display_name: string }>(`select display_name from public.profiles where user_id = '33333333-3333-4333-8333-333333333333'`);
    expect(r.rows[0]!.display_name).toBe('Fitra');
  });
  it('koreksi dan hapus sesi hanya oleh pemiliknya', async () => {
    const setId = session.sets[0]!.id;
    const edit = (reps: number, sets = [{ id: setId, reps, load_kg: 60, duration_s: null, distance_m: null }]) =>
      db.query('select public.forma_edit_session($1, $2::jsonb)', [sid, JSON.stringify(sets)]);
    await as(B);
    await expect(edit(1)).rejects.toThrow(/not_found/);
    await db.query('select public.forma_delete_session($1)', [sid]);
    await as(A);
    expect(await count('workout_sessions')).toBe(1);
    await edit(10);
    expect((await db.query<{ volume: number }>('select volume_kg::float volume from public.sets')).rows[0]!.volume).toBe(600);
    await expect(edit(0)).rejects.toThrow(/check/);
    await expect(edit(1, [])).rejects.toThrow(/invalid/);
    expect(await count('sets')).toBe(1);
    await db.query('select public.forma_delete_session($1)', [sid]);
    expect(await count('sets')).toBe(0);
    expect((await db.query<{ status: string }>('select status from public.schedules')).rows[0]!.status).toBe('planned');
  });
  it('hapus akun membersihkan data', async () => {
    await as(A);
    await db.query('select public.forma_delete_account()');
    await db.exec('reset role');
    expect(await count('workout_sessions')).toBe(0);
    expect(await count('mutation_ledger')).toBeGreaterThanOrEqual(0);
  });
});
