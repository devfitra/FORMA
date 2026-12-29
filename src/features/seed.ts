import { t } from '../i18n';
import { backend } from '../data';
import { CATALOG } from '../domain/catalog';
import { addDays, dateKey, uid } from '../domain/rules';
import type { MutationOp, RoutineExercise, SetRecord } from '../domain/types';

/** Akun contoh khusus mode demo, agar semua layar bisa langsung dicoba. */
export async function seedDemo() {
  const res = await backend.signUp(`contoh-${uid().slice(0, 8)}@demo.forma`, uid(), t('Sample Athlete'));
  if (res === 'confirm_email') return;
  const run = (m: MutationOp) => backend.mutate({ ...m, mutation_id: uid() });
  const ex = (name: string) => CATALOG.find((e) => e.name === name)!;
  const plans: [string, [string, number][]][] = [
    ['Push Day', [['Bench Press', 50], ['Overhead Press', 30], ['Triceps Pushdown', 22.5]]],
    ['Pull Day', [['Deadlift', 80], ['Lat Pulldown', 45], ['Barbell Curl', 22.5]]],
    ['Leg Day', [['Back Squat', 65], ['Romanian Deadlift', 55], ['Calf Raise', 40]]],
  ];
  const routines = plans.map(([title, list]) => ({
    id: uid(), title, list,
    items: list.map(([n]): RoutineExercise => ({ id: uid(), exercise_id: ex(n).id, planned_sets: 3, rest_seconds: 90, origin: 'global' })),
  }));
  for (const r of routines) await run({ op: 'save_routine', payload: { id: r.id, title: r.title, items: r.items } });

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = dateKey(new Date(), tz);
  const offsets = [-40, -38, -35, -33, -31, -28, -26, -24, -21, -19, -17, -14, -12, -10, -7, -5, -3, -1];
  for (const [i, off] of offsets.entries()) {
    const r = routines[i % 3]!;
    const sets: SetRecord[] = [];
    for (const [name, base] of r.list) {
      const e = ex(name);
      for (let s = 0; s < 3; s++) sets.push({
        id: uid(), exercise_id: e.id, exercise_name: e.name, muscle: e.muscle, metric_kind: e.metric_kind, position: sets.length,
        reps: 10 - s, load_kg: base + Math.floor(i / 3) * 2.5, duration_s: null, distance_m: null,
      });
    }
    const start = new Date(`${addDays(today, off)}T11:00:00Z`);
    await run({ op: 'save_session', payload: { id: uid(), schedule_id: null, title: r.title, status: 'completed', started_at: start.toISOString(), ended_at: new Date(+start + 3300_000).toISOString(), sets } });
  }
  for (const [i, off] of [0, 2, 4, 7].entries()) {
    await run({ op: 'save_schedule', payload: { id: uid(), routine_id: routines[i % 3]!.id, date: addDays(today, off), time: '18:00', timezone: tz } });
  }
}
