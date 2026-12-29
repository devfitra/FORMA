import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/domain/catalog';
import { applyMutation } from '../src/domain/reducer';
import { draftSetError, personalRecords, sessionVolume, toKg, upcoming, weekStart, draftRecords } from '../src/domain/rules';
import type { Schedule, Session, SetRecord, Snapshot } from '../src/domain/types';

const set = (p: Partial<SetRecord>): SetRecord => ({ id: crypto.randomUUID(), exercise_id: 'e', exercise_name: 'Bench', muscle: 'Dada', metric_kind: 'reps_load', position: 0, reps: 5, load_kg: 100, duration_s: null, distance_m: null, ...p });
const session = (sets: SetRecord[], status: 'completed' | 'abandoned' = 'completed'): Session => ({ id: crypto.randomUUID(), owner_id: 'u', schedule_id: null, title: 'A', status, started_at: '2026-12-01T10:00:00Z', ended_at: '2026-12-01T11:00:00Z', sets });
const empty = (): Snapshot => ({
  profile: { user_id: 'u', display_name: 'A', timezone: 'Asia/Jakarta', theme: 'dark', weight_unit: 'kg', distance_unit: 'km' },
  preferences: { user_id: 'u', weekly_target_count: 3, default_rest_seconds: 90 },
  exercises: [...CATALOG], routines: [], schedules: [], sessions: [],
});

describe('aturan domain', () => {
  it('volume hanya dari reps × beban', () => {
    expect(sessionVolume(session([set({}), set({ metric_kind: 'duration', reps: null, load_kg: null, duration_s: 60 })]))).toBe(500);
  });
  it('rekor mengabaikan sesi yang ditinggalkan', () => {
    const pr = personalRecords([session([set({ load_kg: 80 })]), session([set({ load_kg: 200 })], 'abandoned')]);
    expect(pr.find((r) => r.kind === 'load')!.value).toBe(80);
  });
  it('minggu mulai Senin', () => {
    expect(weekStart('2027-01-03')).toBe('2026-12-28');
    expect(weekStart('2026-12-28')).toBe('2026-12-28');
  });
  it('jadwal mendatang: maksimal 3, 30 hari, tanpa yang dibatalkan', () => {
    const s = (date: string, status: Schedule['status'] = 'planned'): Schedule => ({ id: date, owner_id: 'u', routine_id: 'r', date, time: null, timezone: 'UTC', status });
    const out = upcoming([s('2027-02-20'), s('2027-01-05'), s('2027-01-02', 'cancelled'), s('2027-01-03'), s('2027-01-04'), s('2027-01-06')], '2027-01-01');
    expect(out.map((x) => x.date)).toEqual(['2027-01-03', '2027-01-04', '2027-01-05']);
  });
  it('validasi set dan konversi satuan', () => {
    expect(draftSetError('reps_load', { reps: '0', load: '10', duration: '', distance: '' })).toBeTruthy();
    expect(draftSetError('reps_load', { reps: '8', load: '22,5', duration: '', distance: '' })).toBeNull();
    expect(toKg(220.462, 'lb')).toBeCloseTo(100, 2);
  });
  it('CAS menolak revisi lama dan latihan global', () => {
    const save = (rev: number | null, id = 'x') => ({ mutation_id: 'm', op: 'save_exercise' as const, payload: { id, name: 'Curl', muscle: 'Lengan' as const, metric_kind: 'reps_load' as const, expected_revision: rev } });
    const db = applyMutation(empty(), save(null));
    expect(() => applyMutation(db, save(9))).toThrow(/changed/);
    expect(() => applyMutation(empty(), save(1, CATALOG[0]!.id))).toThrow(/Built-in/);
  });
});

describe('rekor saat latihan', () => {
  it('menandai hanya kenaikan dari rekor lama', () => {
    const old = { id: 's0', status: 'completed', started_at: '2026-01-01', sets: [{ exercise_id: 'e', exercise_name: 'Bench', metric_kind: 'reps_load', load_kg: 60, reps: 8, duration_s: null }] };
    const set = (id: string, load: string) => ({ id, load, reps: '8', duration: '', distance: '', done: true });
    const draft = { session_id: 's1', entries: [{ exercise_id: 'e', metric_kind: 'reps_load', sets: [set('a', '60'), set('b', '62,5'), set('c', '62,5'), set('d', '65')] }] };
    expect([...draftRecords(draft as never, [old] as never, 'kg').keys()]).toEqual(['b', 'd']);
    expect(draftRecords(draft as never, [], 'kg').size).toBe(0);
  });
});
