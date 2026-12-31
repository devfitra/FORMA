export type MetricKind = 'reps_load' | 'duration';
export type Muscle = 'Dada' | 'Punggung' | 'Kaki' | 'Bahu' | 'Lengan' | 'Inti' | 'Kardio';
export const MUSCLES: Muscle[] = ['Dada', 'Punggung', 'Kaki', 'Bahu', 'Lengan', 'Inti', 'Kardio'];

export interface Profile {
  user_id: string; display_name: string; timezone: string;
  theme: 'light' | 'dark' | 'system'; weight_unit: 'kg' | 'lb'; distance_unit: 'km' | 'mile';
}
export interface Preferences { user_id: string; weekly_target_count: number; default_rest_seconds: number }
export interface Exercise {
  id: string; owner_id: string | null; name: string; muscle: Muscle;
  metric_kind: MetricKind; revision: number; archived: boolean;
}
export interface RoutineExercise {
  id: string; exercise_id: string; planned_sets: number; rest_seconds: number; origin: 'global' | 'custom';
}
export interface Routine { id: string; owner_id: string; title: string; archived: boolean; items: RoutineExercise[] }
export type ScheduleStatus = 'planned' | 'completed' | 'cancelled';
export interface Schedule {
  id: string; owner_id: string; routine_id: string; date: string; time: string | null;
  timezone: string; status: ScheduleStatus;
}
export type SessionStatus = 'completed' | 'abandoned';
/** Catatan aktual. Nama & metrik disalin (snapshot) agar histori tidak berubah. */
export interface SetRecord {
  id: string; exercise_id: string; exercise_name: string; muscle: Muscle; metric_kind: MetricKind;
  position: number; reps: number | null; load_kg: number | null; duration_s: number | null; distance_m: number | null;
}
export interface Session {
  id: string; owner_id: string; schedule_id: string | null; title: string; status: SessionStatus;
  started_at: string; ended_at: string; sets: SetRecord[];
}
export interface Snapshot {
  profile: Profile; preferences: Preferences;
  exercises: Exercise[]; routines: Routine[]; schedules: Schedule[]; sessions: Session[];
}

/** Draf workout aktif: hanya ada di perangkat sampai server mengonfirmasi. */
export interface DraftSet { id: string; reps: string; load: string; duration: string; distance: string; done: boolean }
export interface DraftEntry {
  key: string; exercise_id: string; name: string; muscle: Muscle; metric_kind: MetricKind;
  rest_seconds: number; sets: DraftSet[];
}
export interface Draft {
  session_id: string; owner_id: string; schedule_id: string | null; title: string; started_at: string;
  entries: DraftEntry[];
  /** Terisi setelah tombol Selesai ditekan namun hasil server belum pasti. */
  active_at?: string; // isian terakhir
  pending: Mutation | null;
}

export type MutationOp =
  | { op: 'save_exercise'; payload: { id: string; name: string; muscle: Muscle; metric_kind: MetricKind; expected_revision: number | null } }
  | { op: 'archive_exercise'; payload: { id: string; expected_revision: number } }
  | { op: 'save_routine'; payload: { id: string; title: string; items: RoutineExercise[] } }
  | { op: 'archive_routine'; payload: { id: string } }
  | { op: 'save_schedule'; payload: { id: string; routine_id: string; date: string; time: string | null; timezone: string } }
  | { op: 'cancel_schedule'; payload: { id: string } }
  | { op: 'save_session'; payload: Omit<Session, 'owner_id'> }
  | { op: 'edit_session'; payload: { id: string; sets: Pick<SetRecord, 'id' | 'reps' | 'load_kg' | 'duration_s' | 'distance_m'>[] } }
  | { op: 'delete_session'; payload: { id: string } }
  | { op: 'update_profile'; payload: Partial<Omit<Profile, 'user_id'>> & Partial<Omit<Preferences, 'user_id'>> };
export type Mutation = MutationOp & { mutation_id: string };
