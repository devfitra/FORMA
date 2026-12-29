import { t } from '../i18n';
import { CATALOG } from '../domain/catalog';
import { applyMutation, DomainError } from '../domain/reducer';
import type { Mutation, Snapshot } from '../domain/types';
import type { Backend, User } from './backend';
import { del, get, put, tx } from './idb';

interface Account { id: string; email: string; salt: string; hash: string }
const SESSION = 'forma.session';

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function derive(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 120_000 }, key, 256));
}

/** Mode Demo: akun dan data hanya di browser ini. Bukan untuk produksi multi-perangkat. */
export class LocalBackend implements Backend {
  readonly mode = 'demo' as const;
  private user: User | null = null;

  private remember(u: User) {
    this.user = u;
    try { localStorage.setItem(SESSION, JSON.stringify(u)); } catch { /* sesi hanya di memori */ }
    return u;
  }
  async currentUser() {
    if (!this.user) {
      try { this.user = JSON.parse(localStorage.getItem(SESSION) ?? 'null') as User | null; } catch { this.user = null; }
    }
    if (this.user && !(await get('data', this.user.id))) this.user = null;
    return this.user;
  }
  async signUp(email: string, password: string, name: string) {
    const key = email.trim().toLowerCase();
    if (await get('users', key)) throw new DomainError('exists', t('This email is already registered. Please log in.'));
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const account: Account = { id: crypto.randomUUID(), email: key, salt, hash: await derive(password, salt) };
    const snapshot: Snapshot = {
      profile: {
        user_id: account.id, display_name: name.trim() || t('Athlete'), theme: 'dark', weight_unit: 'kg', distance_unit: 'km',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta',
      },
      preferences: { user_id: account.id, weekly_target_count: 3, default_rest_seconds: 90 },
      exercises: [], routines: [], schedules: [], sessions: [],
    };
    await put('data', account.id, snapshot);
    await put('users', key, account);
    return this.remember({ id: account.id, email: key });
  }
  async signIn(email: string, password: string) {
    const a = await get<Account>('users', email.trim().toLowerCase());
    if (!a || (await derive(password, a.salt)) !== a.hash) throw new DomainError('auth', t('Wrong email or password.'));
    return this.remember({ id: a.id, email: a.email });
  }
  async signOut() {
    this.user = null;
    try { localStorage.removeItem(SESSION); } catch { /* abaikan */ }
  }
  private me(): User {
    if (!this.user) throw new DomainError('auth', t('Your session ended. Please log in again.'));
    return this.user;
  }
  async load() {
    const db = await get<Snapshot>('data', this.me().id);
    if (!db) throw new DomainError('not_found', t('Account data not found.'));
    db.exercises = [...CATALOG, ...db.exercises.filter((e) => e.owner_id)];
    return db;
  }
  async mutate(m: Mutation) {
    const id = this.me().id;
    const fingerprint = JSON.stringify([m.op, m.payload]);
    const ledgerKey = `${id}:${m.mutation_id}`;
    let error: unknown;
    // Baca, validasi, dan tulis dalam satu transaksi agar antar-tab tidak saling menimpa.
    await tx<void>(['data', 'ledger'], 'readwrite', (s) => {
      const seen = s('ledger').get(ledgerKey);
      seen.onsuccess = () => {
        if (seen.result !== undefined) {
          if (seen.result !== fingerprint) error = new DomainError('mutation_reuse', t('This mutation ID was used for different data.'));
          return;
        }
        const cur = s('data').get(id);
        cur.onsuccess = () => {
          try {
            const db = cur.result as Snapshot;
            db.exercises = [...CATALOG, ...db.exercises.filter((e) => e.owner_id)];
            s('data').put(applyMutation(db, m), id);
            s('ledger').put(fingerprint, ledgerKey);
          } catch (e) { error = e; }
        };
      };
      return () => undefined;
    });
    if (error) throw error;
  }
  async deleteAccount() {
    const u = this.me();
    await del('users', u.email);
    await del('data', u.id);
    await del('drafts', u.id);
    await tx<void>(['ledger'], 'readwrite', (s) => { s('ledger').delete(IDBKeyRange.bound(`${u.id}:`, `${u.id}:\uffff`)); return () => undefined; });
    await this.signOut();
  }
}
