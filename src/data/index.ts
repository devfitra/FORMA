import type { Backend } from './backend';
import { CloudBackend } from './cloud';
import { LocalBackend } from './local';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const backend: Backend = url && key ? new CloudBackend(url, key) : new LocalBackend();
