import type { Mutation, Snapshot } from './types';

export class DomainError extends Error {
  constructor(public code: string, message: string) { super(message); }
}
const fail = (code: string, msg: string): never => { throw new DomainError(code, msg); };
const clean = (s: string, what: string) => {
  const t = s.trim();
  return t.length >= 1 && t.length <= 60 ? t : fail('invalid', `${what} harus 1–60 karakter.`);
};
const int = (n: number, min: number, max: number, what: string) =>
  Number.isInteger(n) && n >= min && n <= max ? n : fail('invalid', `${what} harus ${min}–${max}.`);

/** Aturan mutasi untuk mode lokal. Cerminan dari fungsi SQL forma_mutate. */
export function applyMutation(db: Snapshot, m: Mutation): Snapshot {
  const next: Snapshot = structuredClone(db);
  const me = db.profile.user_id;
  const mine = <T extends { id: string }>(list: T[], id: string): T => list.find((x) => x.id === id) ?? fail('not_found', 'Data tidak ditemukan.');

  switch (m.op) {
    case 'save_exercise': {
      const p = m.payload;
      const name = clean(p.name, 'Nama latihan');
      const cur = next.exercises.find((x) => x.id === p.id);
      if (!cur) {
        next.exercises.push({ id: p.id, owner_id: me, name, muscle: p.muscle, metric_kind: p.metric_kind, revision: 1, archived: false });
      } else {
        if (cur.owner_id !== me) fail('forbidden', 'Latihan global tidak bisa diubah.');
        if (cur.revision !== p.expected_revision) fail('conflict', 'Latihan sudah diubah di tempat lain. Muat ulang lalu coba lagi.');
        if (cur.metric_kind !== p.metric_kind) fail('invalid', 'Jenis metrik tidak bisa diubah.');
        Object.assign(cur, { name, muscle: p.muscle, revision: cur.revision + 1 });
      }
      break;
    }
    case 'archive_exercise': {
      const cur = mine(next.exercises, m.payload.id);
      if (cur.owner_id !== me) fail('forbidden', 'Latihan global tidak bisa diarsipkan.');
      if (cur.revision !== m.payload.expected_revision) fail('conflict', 'Latihan sudah diubah di tempat lain.');
      cur.archived = true;
      cur.revision += 1;
      break;
    }
    case 'save_routine': {
      const p = m.payload;
      const title = clean(p.title, 'Nama rutinitas');
      if (p.items.length < 1 || p.items.length > 30) fail('invalid', 'Rutinitas berisi 1–30 latihan.');
      const cur = next.routines.find((x) => x.id === p.id);
      for (const it of p.items) {
        const ex = mine(next.exercises, it.exercise_id);
        const already = cur?.items.some((o) => o.exercise_id === it.exercise_id);
        if (ex.archived && !already) fail('invalid', `${ex.name} sudah diarsipkan.`);
        int(it.planned_sets, 1, 20, 'Jumlah set');
        int(it.rest_seconds, 0, 900, 'Istirahat (detik)');
      }
      if (cur) Object.assign(cur, { title, items: p.items });
      else next.routines.push({ id: p.id, owner_id: me, title, archived: false, items: p.items });
      break;
    }
    case 'archive_routine': {
      mine(next.routines, m.payload.id).archived = true;
      // Jadwal mendatang dibatalkan; histori sesi tetap utuh.
      next.schedules.forEach((s) => { if (s.routine_id === m.payload.id && s.status === 'planned') s.status = 'cancelled'; });
      break;
    }
    case 'save_schedule': {
      const p = m.payload;
      if (mine(next.routines, p.routine_id).archived) fail('invalid', 'Rutinitas sudah diarsipkan.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) fail('invalid', 'Pilih tanggal.');
      if (next.schedules.some((x) => x.id === p.id)) fail('conflict', 'Jadwal sudah ada.');
      next.schedules.push({ ...p, owner_id: me, status: 'planned' });
      break;
    }
    case 'cancel_schedule': {
      const s = mine(next.schedules, m.payload.id);
      if (s.status !== 'planned') fail('invalid', 'Hanya jadwal aktif yang bisa dibatalkan.');
      s.status = 'cancelled';
      break;
    }
    case 'save_session': {
      const p = m.payload;
      if (next.sessions.some((x) => x.id === p.id)) fail('already_saved', 'Sesi ini sudah tersimpan.');
      const title = clean(p.title, 'Nama sesi');
      if (p.status === 'completed' && p.sets.length === 0) fail('invalid', 'Centang minimal satu set sebelum menyelesaikan.');
      const sch = p.schedule_id ? next.schedules.find((x) => x.id === p.schedule_id) : undefined;
      if (sch && p.status === 'completed') sch.status = 'completed';
      next.sessions.push({ ...p, title, schedule_id: sch?.id ?? null, owner_id: me });
      break;
    }
    case 'update_profile': {
      const p = m.payload;
      if (p.display_name !== undefined) next.profile.display_name = clean(p.display_name, 'Nama tampilan');
      for (const k of ['timezone', 'theme', 'weight_unit', 'distance_unit'] as const) {
        if (p[k] !== undefined) (next.profile as unknown as Record<string, string>)[k] = p[k]!;
      }
      if (p.weekly_target_count !== undefined) next.preferences.weekly_target_count = int(p.weekly_target_count, 1, 14, 'Target mingguan');
      if (p.default_rest_seconds !== undefined) next.preferences.default_rest_seconds = int(p.default_rest_seconds, 0, 900, 'Istirahat (detik)');
      break;
    }
  }
  return next;
}
