import { MESSAGES } from './messages';

export const LANGS = [
  { code: 'en', name: 'English', locale: 'en-GB' },
  { code: 'id', name: 'Indonesia', locale: 'id-ID' },
  { code: 'es', name: 'Español', locale: 'es-ES' },
  { code: 'ja', name: '日本語', locale: 'ja-JP' },
  { code: 'zh', name: '中文', locale: 'zh-CN' },
] as const;
export type Lang = (typeof LANGS)[number]['code'];
const KEY = 'forma.lang';
const COLUMN: Record<Exclude<Lang, 'en'>, number> = { id: 0, es: 1, ja: 2, zh: 3 };

/** Default Inggris; pilihan pengguna diingat di perangkat ini. */
function stored(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    return LANGS.find((l) => l.code === v)?.code ?? 'en';
  } catch { return 'en'; }
}
let current: Lang = stored();
export const lang = () => current;
export const locale = () => LANGS.find((l) => l.code === current)!.locale;
export function setLang(next: Lang) {
  current = next;
  try { localStorage.setItem(KEY, next); } catch { /* hanya untuk sesi ini */ }
}
/** Teks Inggris adalah kuncinya; teks yang tidak dikenal (mis. pesan server) dikembalikan apa adanya. */
export function t(key: string, vars: Record<string, unknown> = {}): string {
  const text = current === 'en' ? key : MESSAGES[key]?.[COLUMN[current]] ?? key;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

const MUSCLE: Record<string, string> = { Dada: 'Chest', Punggung: 'Back', Kaki: 'Legs', Bahu: 'Shoulders', Lengan: 'Arms', Inti: 'Core', Kardio: 'Cardio' };
/** Nilai otot di database tetap; hanya tampilannya yang diterjemahkan. */
export const muscleName = (m: string) => t(MUSCLE[m] ?? m);
