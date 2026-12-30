import { t } from '../i18n';
import type { Draft, Schedule, Session, SetRecord } from './types';

export const uid = (): string => crypto.randomUUID();
export const LB = 2.2046226218;
export const MILE_M = 1609.344;

export const toKg = (v: number, unit: 'kg' | 'lb') => Math.round((unit === 'kg' ? v : v / LB) * 1000) / 1000;
export const fromKg = (kg: number, unit: 'kg' | 'lb') => Math.round((unit === 'kg' ? kg : kg * LB) * 10) / 10;
export const toMeters = (v: number, unit: 'km' | 'mile') => Math.round(v * (unit === 'km' ? 1000 : MILE_M));
export const fromMeters = (m: number, unit: 'km' | 'mile') => Math.round((m / (unit === 'km' ? 1000 : MILE_M)) * 100) / 100;

/** Volume = beban × repetisi, hanya set reps_load yang valid (FR-ANA-05/06). */
export const setVolume = (s: SetRecord): number =>
  s.metric_kind === 'reps_load' && (s.reps ?? 0) > 0 && (s.load_kg ?? 0) > 0 ? s.reps! * s.load_kg! : 0;
export const sessionVolume = (s: Session): number => s.sets.reduce((a, x) => a + setVolume(x), 0);
export const completedSessions = (all: Session[]) => all.filter((s) => s.status === 'completed');

/** Tanggal YYYY-MM-DD menurut zona waktu pengguna. */
export function dateKey(d: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}
export const parseKey = (k: string) => new Date(k + 'T12:00:00Z');
export function addDays(key: string, n: number): string {
  const d = parseKey(key);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Senin sebagai awal minggu (FR-CAL-03). */
export const weekStart = (key: string) => addDays(key, -((parseKey(key).getUTCDay() + 6) % 7));

/** Maksimal 3 jadwal aktif dalam 30 hari, urut tanggal lalu waktu (FR-DASH-06/07). */
export function upcoming(schedules: Schedule[], today: string): Schedule[] {
  const last = addDays(today, 30);
  return schedules
    .filter((s) => s.status === 'planned' && s.date >= today && s.date <= last)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '99').localeCompare(b.time ?? '99'))
    .slice(0, 3);
}

export interface Record_ { exercise_id: string; name: string; kind: 'load' | 'reps' | 'duration' | 'volume'; value: number; reps: number | null; at: string }
/** Rekor dari data aktual saja — tanpa estimasi 1RM (FR-ANA-04). */
export function personalRecords(sessions: Session[]): Record_[] {
  const best = new Map<string, Record_>();
  const offer = (r: Record_) => {
    const k = r.exercise_id + r.kind;
    if (r.value > 0 && r.value > (best.get(k)?.value ?? 0)) best.set(k, r);
  };
  for (const s of completedSessions(sessions).sort((a, b) => a.started_at.localeCompare(b.started_at))) {
    for (const x of s.sets) {
      const base = { exercise_id: x.exercise_id, name: x.exercise_name, at: s.started_at, reps: x.reps };
      if (x.metric_kind === 'duration') offer({ ...base, kind: 'duration', value: x.duration_s ?? 0 });
      else {
        offer({ ...base, kind: 'load', value: x.load_kg ?? 0 });
        offer({ ...base, kind: 'volume', value: setVolume(x) });
        if (!x.load_kg) offer({ ...base, kind: 'reps', value: x.reps ?? 0 });
      }
    }
  }
  return [...best.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Angka dari input pengguna; menerima koma desimal. NaN bila tidak valid. */
export function num(v: string): number {
  const t = v.trim().replace(',', '.');
  return t === '' ? 0 : /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

/** Ubah draf menjadi set aktual; hanya set yang dicentang yang disimpan. */
export function draftToSets(d: Draft, wu: 'kg' | 'lb', du: 'km' | 'mile'): SetRecord[] {
  const out: SetRecord[] = [];
  for (const e of d.entries) {
    for (const s of e.sets) {
      if (!s.done) continue;
      const timed = e.metric_kind === 'duration';
      out.push({
        id: s.id, exercise_id: e.exercise_id, exercise_name: e.name, muscle: e.muscle, metric_kind: e.metric_kind,
        position: out.length,
        reps: timed ? null : Math.floor(num(s.reps)),
        load_kg: timed ? null : toKg(num(s.load), wu),
        duration_s: timed ? Math.floor(num(s.duration)) : null,
        distance_m: timed && num(s.distance) > 0 ? toMeters(num(s.distance), du) : null,
      });
    }
  }
  return out;
}

export function draftSetError(kind: 'reps_load' | 'duration', s: { reps: string; load: string; duration: string; distance: string }): string | null {
  if (kind === 'duration') {
    const d = num(s.duration);
    if (!(d >= 1 && d <= 86400)) return t('Enter a duration of 1–86400 seconds.');
    if (Number.isNaN(num(s.distance))) return t('Distance must be a number.');
    return null;
  }
  const r = num(s.reps), l = num(s.load);
  if (!(Number.isInteger(r) && r >= 1 && r <= 1000)) return t('Enter 1–1000 reps.');
  if (!(l >= 0 && l <= 2000)) return t('Load must be 0–2000.');
  return null;
}

/**
 * Set mana dalam draf yang memecahkan rekor lama: beban, repetisi (tanpa beban), atau durasi.
 * Latihan tanpa riwayat tidak dianggap pecah rekor. Hanya set pertama yang menaikkan angka yang ditandai.
 */
export function draftRecords(d: Draft, sessions: Session[], wu: 'kg' | 'lb'): Map<string, 'load' | 'reps' | 'duration'> {
  const old = personalRecords(sessions.filter((s) => s.id !== d.session_id));
  const out = new Map<string, 'load' | 'reps' | 'duration'>();
  const best = new Map<string, number>();
  for (const e of d.entries) {
    for (const s of e.sets) {
      if (!s.done) continue;
      const load = toKg(num(s.load), wu);
      const kind = e.metric_kind === 'duration' ? 'duration' : load > 0 ? 'load' : 'reps';
      const value = kind === 'duration' ? Math.floor(num(s.duration)) : kind === 'load' ? load : Math.floor(num(s.reps));
      const key = e.exercise_id + kind;
      const prev = best.get(key) ?? old.find((r) => r.exercise_id === e.exercise_id && r.kind === kind)?.value;
      // toleransi kecil: konversi lb ke kg dan sebaliknya tidak boleh dianggap kenaikan
      if (prev !== undefined && value > prev + 0.05) { out.set(s.id, kind); best.set(key, value); }
    }
  }
  return out;
}

/** Sesi selesai terakhir yang memuat latihan ini, sebagai acuan saat latihan. */
export function lastPerformance(sessions: Session[], exerciseId: string, exceptId?: string): { at: string; sets: SetRecord[] } | null {
  const last = sessions
    .filter((s) => s.status === 'completed' && s.id !== exceptId && s.sets.some((x) => x.exercise_id === exerciseId))
    .sort((a, b) => b.started_at.localeCompare(a.started_at))[0];
  return last ? { at: last.started_at, sets: last.sets.filter((x) => x.exercise_id === exerciseId) } : null;
}
