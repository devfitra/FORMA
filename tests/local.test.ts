import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { LocalBackend } from '../src/data/local';

describe('penyimpanan lokal', () => {
  it('pengulangan mutation_id tidak menduplikasi, dan data antar akun terpisah', async () => {
    const b = new LocalBackend();
    await b.signUp('a@x.id', 'rahasia123', 'A');
    const m = { mutation_id: crypto.randomUUID(), op: 'save_session' as const, payload: { id: crypto.randomUUID(), schedule_id: null, title: 'T', status: 'abandoned' as const, started_at: '2026-12-01T10:00:00Z', ended_at: '2026-12-01T10:05:00Z', sets: [] } };
    await b.mutate(m);
    await b.mutate(m);
    expect((await b.load()).sessions).toHaveLength(1);
    await expect(b.mutate({ ...m, payload: { ...m.payload, title: 'lain' } })).rejects.toThrow(/different/);
    await b.signOut();
    await b.signUp('b@x.id', 'rahasia123', 'B');
    expect((await b.load()).sessions).toHaveLength(0);
    await expect(b.signIn('a@x.id', 'salahsalah')).rejects.toThrow(/Wrong/);
  });
});
