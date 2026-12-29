import type { Draft } from '../domain/types';
import { del, get, put } from './idb';

let queue: Promise<unknown> = Promise.resolve();
/** Penulisan diserialkan supaya draf lama tidak menimpa draf baru. */
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job, job);
  queue = next.catch(() => undefined);
  return next;
}
export const loadDraft = (userId: string) => enqueue(() => get<Draft>('drafts', userId));
export const saveDraft = (d: Draft) => { const copy = structuredClone(d); return enqueue(() => put('drafts', d.owner_id, copy)); };
export const clearDraft = (userId: string) => enqueue(() => del('drafts', userId));
