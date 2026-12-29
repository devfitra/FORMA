import { locale, t } from '../i18n';
import { fromKg, parseKey } from '../domain/rules';
import type { Profile } from '../domain/types';

export const n = (v: number) => (Math.round(v * 10) / 10).toLocaleString(locale());
export const weight = (kg: number, p: Profile) => `${n(fromKg(kg, p.weight_unit))} ${p.weight_unit}`;
export const dayLabel = (key: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  new Intl.DateTimeFormat(locale(), { ...opts, timeZone: 'UTC' }).format(parseKey(key));
export const clock = (sec: number) => {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
  return `${h ? h + ':' : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};
export const minutes = (a: string, b: string) => t('{n} min', { n: Math.max(1, Math.round((+new Date(b) - +new Date(a)) / 60000)) });
