import { t } from '../i18n';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '../domain/reducer';
import type { Mutation, Snapshot } from '../domain/types';
import { type Backend, UncertainError, type User } from './backend';

/** Pesan dari fungsi SQL berbahasa Indonesia; dipetakan ke kunci terjemahan. */
export const SQL_MESSAGES: Record<string, string> = {
  'Silakan masuk lagi.': 'Your session ended. Please log in again.',
  'ID mutasi dipakai untuk data berbeda.': 'This mutation ID was used for different data.',
  'Latihan ini tidak bisa diubah.': 'This exercise cannot be changed.',
  'Latihan sudah diubah di tempat lain.': 'The exercise was changed elsewhere.',
  'Jenis metrik tidak bisa diubah.': 'The tracking type cannot be changed.',
  'Latihan tidak bisa diarsipkan. Muat ulang.': 'The exercise cannot be archived. Reload.',
  'Rutinitas berisi 1–30 latihan.': 'A routine holds 1–30 exercises.',
  'Rutinitas bukan milikmu.': 'This routine is not yours.',
  'Ada latihan yang tidak tersedia.': 'Some exercise is not available.',
  'Rutinitas tidak ditemukan.': 'Routine not found.',
  'Rutinitas tidak tersedia.': 'Routine not available.',
  'Hanya jadwal aktif yang bisa dibatalkan.': 'Only an active schedule can be cancelled.',
  'Sesi ini sudah tersimpan.': 'This session is already saved.',
  'Centang minimal satu set.': 'Check off at least one set.',
  'Operasi tidak dikenal.': 'Unknown operation.',
  'Sesi tidak ditemukan.': 'Session not found.',
};

export class CloudBackend implements Backend {
  readonly mode = 'cloud' as const;
  private sb: SupabaseClient;
  constructor(url: string, key: string) { this.sb = createClient(url, key, { auth: { flowType: 'pkce' } }); }

  private toUser = (u: { id: string; email?: string }): User => ({ id: u.id, email: u.email ?? '' });
  async currentUser() {
    const { data } = await this.sb.auth.getSession();
    return data.session ? this.toUser(data.session.user) : null;
  }
  async signUp(email: string, password: string, name: string) {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const { data, error } = await this.sb.auth.signUp({ email, password, options: { data: { display_name: name, timezone } } });
    if (error) throw new DomainError('auth', error.message);
    return data.session && data.user ? this.toUser(data.user) : ('confirm_email' as const);
  }
  async signIn(email: string, password: string) {
    const { data, error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) throw new DomainError('auth', error.code === 'email_not_confirmed' ? t('Email not confirmed yet. Check your inbox.') : error.code === 'invalid_credentials' ? t('Wrong email or password.') : error.message);
    return this.toUser(data.user);
  }
  async signInWithGoogle() {
    const { error } = await this.sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${location.origin}/?masuk=google`, queryParams: { prompt: 'select_account' } },
    });
    if (error) throw new DomainError('auth', error.message);
  }
  async signOut() { await this.sb.auth.signOut(); }
  async requestPasswordReset(email: string) {
    const { error } = await this.sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/?reset=1` });
    if (error) throw new DomainError('auth', error.status === 429 ? t('Too many requests. Try again later.') : error.message);
  }
  async updatePassword(password: string) {
    const { error } = await this.sb.auth.updateUser({ password });
    if (error) throw new DomainError('auth', error.code === 'same_password' ? t('The new password must be different from the old one.') : error.message);
  }

  /** Ambil semua baris bertahap (PostgREST membatasi jumlah baris per permintaan). */
  private async all<T>(table: string, select = '*'): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += 500) {
      const { data, error } = await this.sb.from(table).select(select).order(table === 'profiles' || table === 'workout_preferences' ? 'user_id' : 'id').range(from, from + 499);
      if (error) throw new Error(t('Could not load data from the server: {msg}', { msg: error.message }));
      out.push(...(data as T[]));
      if (data.length < 500) return out;
    }
  }
  async load(): Promise<Snapshot> {
    const [profiles, preferences, exercises, routines, schedules, sessions] = await Promise.all([
      this.all<Snapshot['profile']>('profiles'),
      this.all<Snapshot['preferences']>('workout_preferences'),
      this.all<Snapshot['exercises'][number]>('exercises'),
      this.all<Snapshot['routines'][number]>('routines', '*, items:routine_exercises(*)'),
      this.all<Snapshot['schedules'][number]>('schedules'),
      this.all<Snapshot['sessions'][number]>('workout_sessions', '*, sets(*)'),
    ]);
    if (!profiles[0] || !preferences[0]) throw new Error(t('Your profile is not ready. Make sure the migration has been run.'));
    routines.forEach((r) => r.items.sort((a, b) => (a as unknown as { position: number }).position - (b as unknown as { position: number }).position));
    sessions.forEach((s) => s.sets.sort((a, b) => a.position - b.position));
    schedules.forEach((s) => { s.time = s.time?.slice(0, 5) ?? null; });
    return { profile: profiles[0], preferences: preferences[0], exercises, routines, schedules, sessions };
  }
  private async rpc(name: string, args?: Record<string, unknown>) {
    const { error, status } = await this.sb.rpc(name, args);
    if (!error) return;
    if (status === 0 || status >= 500) throw new UncertainError(t('The server has not confirmed yet. Try again on a stable connection.'));
    const m = /^FORMA:(\w+):(.*)$/.exec(error.message);
    throw new DomainError(m?.[1] ?? 'server', m ? t(SQL_MESSAGES[m[2]!] ?? m[2]!) : error.message);
  }
  async mutate(m: Mutation) {
    if (m.op === 'edit_session') await this.rpc('forma_edit_session', { p_id: m.payload.id, p_sets: m.payload.sets });
    else if (m.op === 'delete_session') await this.rpc('forma_delete_session', { p_id: m.payload.id });
    else await this.rpc('forma_mutate', { p_mutation_id: m.mutation_id, p_op: m.op, p_payload: m.payload });
  }
  async deleteAccount() {
    await this.rpc('forma_delete_account');
    await this.sb.auth.signOut({ scope: 'local' });
  }
}
