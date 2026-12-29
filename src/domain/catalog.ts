import type { Exercise, MetricKind, Muscle } from './types';

const rows: [string, Muscle, MetricKind][] = [
  ['Bench Press', 'Dada', 'reps_load'], ['Incline Dumbbell Press', 'Dada', 'reps_load'], ['Cable Fly', 'Dada', 'reps_load'], ['Push Up', 'Dada', 'reps_load'],
  ['Deadlift', 'Punggung', 'reps_load'], ['Barbell Row', 'Punggung', 'reps_load'], ['Lat Pulldown', 'Punggung', 'reps_load'], ['Pull Up', 'Punggung', 'reps_load'],
  ['Back Squat', 'Kaki', 'reps_load'], ['Leg Press', 'Kaki', 'reps_load'], ['Romanian Deadlift', 'Kaki', 'reps_load'], ['Walking Lunge', 'Kaki', 'reps_load'], ['Calf Raise', 'Kaki', 'reps_load'],
  ['Overhead Press', 'Bahu', 'reps_load'], ['Lateral Raise', 'Bahu', 'reps_load'], ['Face Pull', 'Bahu', 'reps_load'],
  ['Barbell Curl', 'Lengan', 'reps_load'], ['Hammer Curl', 'Lengan', 'reps_load'], ['Triceps Pushdown', 'Lengan', 'reps_load'], ['Dips', 'Lengan', 'reps_load'],
  ['Plank', 'Inti', 'duration'], ['Hanging Leg Raise', 'Inti', 'reps_load'], ['Cable Crunch', 'Inti', 'reps_load'],
  ['Treadmill Run', 'Kardio', 'duration'], ['Rowing Machine', 'Kardio', 'duration'], ['Stationary Bike', 'Kardio', 'duration'], ['Jump Rope', 'Kardio', 'duration'],
];

/** ID tetap agar sama persis dengan seed SQL. */
export const globalId = (i: number) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
export const CATALOG: Exercise[] = rows.map(([name, muscle, metric_kind], i) => ({
  id: globalId(i), owner_id: null, name, muscle, metric_kind, revision: 1, archived: false,
}));
