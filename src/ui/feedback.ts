import { t } from '../i18n';
import { $, html, mount, Safe } from './html';
import { icon } from './icons';

export function toast(message: string, kind: 'ok' | 'error' = 'ok') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  if (kind === 'error') el.setAttribute('role', 'alert');
  el.textContent = message;
  document.getElementById('toasts')!.append(el);
  setTimeout(() => el.remove(), kind === 'error' ? 6000 : 3000);
}
export const errorText = (e: unknown) => (e instanceof Error && e.message ? e.message : t('Something went wrong. Try again.'));

/** Dialog modal native: fokus terperangkap & Esc bawaan browser. */
export function dialog(title: string, body: Safe): { el: HTMLDialogElement; close: () => void } {
  const el = document.createElement('dialog');
  el.setAttribute('aria-label', title);
  mount(el, html`<header><h2>${title}</h2><button class="iconbtn" data-close aria-label="${t('Close')}">${icon('x')}</button></header>${body}`);
  document.body.append(el);
  const opener = document.activeElement as HTMLElement | null;
  el.addEventListener('close', () => { el.remove(); opener?.focus(); });
  el.addEventListener('click', (e) => { if ((e.target as Element).closest('[data-close]')) el.close(); });
  el.showModal();
  return { el, close: () => el.close() };
}

export function confirmDialog(title: string, message: string, action: string): Promise<boolean> {
  return new Promise((res) => {
    const d = dialog(title, html`<p class="muted">${message}</p>
      <div class="row end"><button class="btn ghost" data-close>${t('Cancel')}</button><button class="btn" data-ok>${action}</button></div>`);
    let ok = false;
    $('[data-ok]', d.el).addEventListener('click', () => { ok = true; d.close(); });
    d.el.addEventListener('close', () => res(ok));
  });
}
