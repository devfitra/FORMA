import { t } from '../i18n';
import type { Mutation, Snapshot } from './types';

export class DomainError extends Error {
  constructor(public code: string, message: string) { super(message); }
}
const fail = (code: string, msg: string): never => { throw new DomainError(code, msg); };
const clean = (s: string, error: string) => {
  const v = s.trim();
  return v.length >= 1 && v.length <= 60 ? v : fail('invalid', t(error));
};
const int = (n: number, min: number, max: number, error: string) =>
  Number.isInteger(n) && n >= min && n <= max ? n : fail('invalid', t(error));

/** Aturan mutasi untuk mode lokal. Cerminan dari fungsi SQL forma_mutate. */
export function applyMutation(db: Snapshot, m: Mutation): Snapshot {
  const next: Snapshot = structuredClone(db);
  const me = db.profile.user_id;
  const mine = <T extends { id: string }>(list: T[], id: string): T => list.find((x) => x.id === id) ?? fail('not_found', t('Data not found.'));

  switch (m.op) {
    case 'save_exercise': {
      const p = m.payload;
      const name = clean(p.name, 'Exercise name must be 1–60 characters.');
      const cur = next.exercises.find((x) => x.id === p.id);
      if (!cur) {
        next.exercises.push({ id: p.id, owner_id: me, name, muscle: p.muscle, metric_kind: p.metric_kind, revision: 1, archived: false });
      } else {
        if (cur.owner_id !== me) fail('forbidden', t('Built-in exercises cannot be changed.'));
        if (cur.revision !== p.expected_revision) fail('conflict', t('The exercise was changed elsewhere. Reload and try again.'));
        if (cur.metric_kind !== p.metric_kind) fail('invalid', t('The tracking type cannot be changed.'));
        Object.assign(cur, { name, muscle: p.muscle, revision: cur.revision + 1 });
      }
      break;
    }
    case 'archive_exercise': {
      const cur = mine(next.exercises, m.payload.id);
      if (cur.owner_id !== me) fail('forbidden', t('Built-in exercises cannot be archived.'));
      if (cur.revision !== m.payload.expected_revision) fail('conflict', t('The exercise was changed elsewhere.'));
      cur.archived = true;
      cur.revision += 1;
      break;
    }
    case 'save_routine': {
      const p = m.payload;
      const title = clean(p.title, 'Routine name must be 1–60 characters.');
      if (p.items.length < 1 || p.items.length > 30) fail('invalid', t('A routine holds 1–30 exercises.'));
      const cur = next.routines.find((x) => x.id === p.id);
      for (const it of p.items) {
        const ex = mine(next.exercises, it.exercise_id);
        const already = cur?.items.some((o) => o.exercise_id === it.exercise_id);
        if (ex.archived && !already) fail('invalid', t('{name} is archived.', { name: ex.name }));
        int(it.planned_sets, 1, 20, 'Set count must be 1–20.');
        int(it.rest_seconds, 0, 900, 'Rest (seconds) must be 0–900.');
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
      if (mine(next.routines, p.routine_id).archived) fail('invalid', t('The routine is archived.'));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) fail('invalid', t('Pick a date.'));
      if (next.schedules.some((x) => x.id === p.id)) fail('conflict', t('That schedule already exists.'));
      next.schedules.push({ ...p, owner_id: me, status: 'planned' });
      break;
    }
    case 'cancel_schedule': {
      const s = mine(next.schedules, m.payload.id);
      if (s.status !== 'planned') fail('invalid', t('Only an active schedule can be cancelled.'));
      s.status = 'cancelled';
      break;
    }
    case 'save_session': {
      const p = m.payload;
      if (next.sessions.some((x) => x.id === p.id)) fail('already_saved', t('This session is already saved.'));
      const title = clean(p.title, 'Session name must be 1–60 characters.');
      if (p.status === 'completed' && p.sets.length === 0) fail('invalid', t('Check off at least one set before finishing.'));
      const sch = p.schedule_id ? next.schedules.find((x) => x.id === p.schedule_id) : undefined;
      if (sch && p.status === 'completed') sch.status = 'completed';
      next.sessions.push({ ...p, title, schedule_id: sch?.id ?? null, owner_id: me });
      break;
    }
    case 'edit_session': {
      const s = mine(next.sessions, m.payload.id);
      const changes = new Map(m.payload.sets.map((x) => [x.id, x]));
      s.sets = s.sets.filter((x) => changes.has(x.id)).map((x) => ({ ...x, ...changes.get(x.id)! }));
      if (!s.sets.length) fail('invalid', t('Check off at least one set.'));
      break;
    }
    case 'delete_session': {
      const gone = next.sessions.find((x) => x.id === m.payload.id);
      next.sessions = next.sessions.filter((x) => x.id !== m.payload.id);
      const sch = next.schedules.find((x) => x.id === gone?.schedule_id);
      if (sch?.status === 'completed' && !next.sessions.some((x) => x.schedule_id === sch.id && x.status === 'completed')) sch.status = 'planned';
      break;
    }
    case 'update_profile': {
      const p = m.payload;
      if (p.display_name !== undefined) next.profile.display_name = clean(p.display_name, 'Display name must be 1–60 characters.');
      for (const k of ['timezone', 'theme', 'weight_unit', 'distance_unit'] as const) {
        if (p[k] !== undefined) (next.profile as unknown as Record<string, string>)[k] = p[k]!;
      }
      if (p.weekly_target_count !== undefined) next.preferences.weekly_target_count = int(p.weekly_target_count, 1, 14, 'Weekly target must be 1–14.');
      if (p.default_rest_seconds !== undefined) next.preferences.default_rest_seconds = int(p.default_rest_seconds, 0, 900, 'Rest (seconds) must be 0–900.');
      break;
    }
  }
  return next;
}
