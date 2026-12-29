export class Safe { constructor(public s: string) {} toString() { return this.s; } }
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]!);
const render = (v: unknown): string =>
  Array.isArray(v) ? v.map(render).join('') : v instanceof Safe ? v.s : v === false || v === null || v === undefined ? '' : esc(v);
/** Template literal yang meng-escape semua nilai secara otomatis. */
export const html = (strings: TemplateStringsArray, ...values: unknown[]) =>
  new Safe(strings.reduce((a, s, i) => a + s + (i < values.length ? render(values[i]) : ''), ''));
export const raw = (s: string) => new Safe(s);
export const mount = (el: Element, content: Safe) => { el.innerHTML = content.s; };
export const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;
export const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];

/** Delegasi klik berbasis data-act; mengembalikan fungsi pelepas. */
export function onAct(root: HTMLElement, handlers: Record<string, (el: HTMLElement, ev: Event) => void>) {
  const fn = (ev: Event) => {
    const el = (ev.target as Element).closest<HTMLElement>('[data-act]');
    if (el && root.contains(el)) handlers[el.dataset.act!]?.(el, ev);
  };
  root.addEventListener('click', fn);
  return () => root.removeEventListener('click', fn);
}
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
