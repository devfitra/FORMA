import { backend } from '../data';
import { uid } from '../domain/rules';
import type { MutationOp, Snapshot } from '../domain/types';
import { errorText, toast } from '../ui/feedback';
import { go } from '../ui/router';

let snapshot: Snapshot | null = null;
export const resetStore = () => { snapshot = null; };
export async function data(): Promise<Snapshot> {
  snapshot ??= await backend.load();
  return snapshot;
}
/** State tampilan hanya berubah setelah backend mengonfirmasi. */
export async function mutate(m: MutationOp): Promise<void> {
  await backend.mutate({ ...m, mutation_id: uid() });
  snapshot = await backend.load();
}
export async function act(m: MutationOp, success: string, after = location.hash): Promise<boolean> {
  try {
    await mutate(m);
    toast(success);
    go(after);
    return true;
  } catch (e) {
    toast(errorText(e), 'error');
    return false;
  }
}

export function applyTheme(theme: 'light' | 'dark' | 'system') {
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
