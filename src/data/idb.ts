import { t } from '../i18n';
const DB = 'forma';
const STORES = ['users', 'data', 'ledger', 'drafts'] as const;
export type Store = (typeof STORES)[number];
let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => STORES.forEach((s) => r.result.createObjectStore(s));
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }).catch((e) => { opening = null; throw e; });
  return opening;
}

/** Resolve hanya setelah transaksi benar-benar commit (tidak ada sukses palsu). */
export async function tx<T>(stores: Store[], mode: IDBTransactionMode, run: (get: (s: Store) => IDBObjectStore) => () => T): Promise<T> {
  const db = await open();
  return new Promise<T>((res, rej) => {
    const trx = db.transaction(stores, mode);
    let result: () => T;
    trx.oncomplete = () => res(result());
    trx.onabort = () => rej(trx.error ?? new Error(t('Storage was cancelled.')));
    result = run((s) => trx.objectStore(s));
  });
}
export const get = <T>(store: Store, key: string) =>
  tx<T | undefined>([store], 'readonly', (s) => { const r = s(store).get(key); return () => r.result as T | undefined; });
export const put = (store: Store, key: string, value: unknown) =>
  tx<void>([store], 'readwrite', (s) => { s(store).put(value, key); return () => undefined; });
export const del = (store: Store, key: string) =>
  tx<void>([store], 'readwrite', (s) => { s(store).delete(key); return () => undefined; });
