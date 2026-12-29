import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '../domain/reducer';
import type { Mutation, Snapshot } from '../domain/types';
import { type Backend, UncertainError, type User } from './backend';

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
    if (error) throw new DomainError('auth', error.code === 'email_not_confirmed' ? 'Email belum dikonfirmasi. Cek kotak masukmu.' : error.code === 'invalid_credentials' ? 'Email atau kata sandi salah.' : error.message);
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
    if (error) throw new DomainError('auth', error.status === 429 ? 'Terlalu banyak permintaan. Coba lagi nanti.' : error.message);
  }
  async updatePassword(password: string) {
    const { error } = await this.sb.auth.updateUser({ password });
    if (error) throw new DomainError('auth', error.code === 'same_password' ? 'Kata sandi baru harus berbeda dari yang lama.' : error.message);
  }

  /** Ambil semua baris bertahap (PostgREST membatasi jumlah baris per permintaan). */
  private async all<T>(table: string, select = '*'): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += 500) {
      const { data, error } = await this.sb.from(table).select(select).order(table === 'profiles' || table === 'workout_preferences' ? 'user_id' : 'id').range(from, from + 499);
      if (error) throw new Error('Gagal memuat data dari server: ' + error.message);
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
    if (!profiles[0] || !preferences[0]) throw new Error('Profil belum siap. Pastikan migration sudah dijalankan.');
    routines.forEach((r) => r.items.sort((a, b) => (a as unknown as { position: number }).position - (b as unknown as { position: number }).position));
    sessions.forEach((s) => s.sets.sort((a, b) => a.position - b.position));
    schedules.forEach((s) => { s.time = s.time?.slice(0, 5) ?? null; });
    return { profile: profiles[0], preferences: preferences[0], exercises, routines, schedules, sessions };
  }
  private async rpc(name: string, args?: Record<string, unknown>) {
    const { error, status } = await this.sb.rpc(name, args);
    if (!error) return;
    if (status === 0 || status >= 500) throw new UncertainError('Server belum mengonfirmasi. Coba lagi saat jaringan stabil.');
    const m = /^FORMA:(\w+):(.*)$/.exec(error.message);
    throw new DomainError(m?.[1] ?? 'server', m?.[2] ?? error.message);
  }
  async mutate(m: Mutation) { await this.rpc('forma_mutate', { p_mutation_id: m.mutation_id, p_op: m.op, p_payload: m.payload }); }
  async deleteAccount() {
    await this.rpc('forma_delete_account');
    await this.sb.auth.signOut({ scope: 'local' });
  }
}
