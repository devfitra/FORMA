import { languageButton } from '../features/language';
import { t } from '../i18n';
import { resetStore } from '../app/store';
import { backend } from '../data';
import { errorText, toast } from './feedback';
import { $$, html } from './html';
import { icon } from './icons';
import { go } from './router';

/** Tombol akun: Profil saya, Pengaturan, Keluar. */
export const accountMenu = (name: string, page: string, place: 'side' | 'top') => html`
  <details class="account at-${place}">
    <summary aria-label="${t('Account menu {name}', { name })}" class="${page === 'profil' || page === 'pengaturan' ? 'on' : ''}">
      <b aria-hidden="true">${[...name.trim()][0]?.toUpperCase() ?? 'A'}</b><span>${name}</span>${icon(place === 'side' ? 'up' : 'down')}
    </summary>
    <div class="menu">
      <a href="#/profil" ${page === 'profil' ? 'aria-current="page"' : ''}>${icon('user')}${t('My profile')}</a>
      <a href="#/pengaturan" ${page === 'pengaturan' ? 'aria-current="page"' : ''}>${icon('settings')}${t('Settings')}</a>
      ${languageButton()}
      <button type="button" data-logout>${icon('logout')}${t('Log out')}</button>
    </div>
  </details>`;

/** Tutup saat klik di luar atau Esc; mengembalikan pelepas listener. */
export function wireAccountMenu(root: HTMLElement): () => void {
  const menus = $$<HTMLDetailsElement>('.account', root);
  const outside = (e: Event) => menus.forEach((m) => { if (!m.contains(e.target as Node)) m.open = false; });
  const esc = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    for (const m of menus.filter((x) => x.open)) { m.open = false; m.querySelector('summary')!.focus(); }
  };
  document.addEventListener('click', outside);
  document.addEventListener('keydown', esc);
  $$('[data-logout]', root).forEach((b) => b.addEventListener('click', async () => {
    try { await backend.signOut(); resetStore(); go('#/'); } catch (e) { toast(errorText(e), 'error'); }
  }));
  return () => { document.removeEventListener('click', outside); document.removeEventListener('keydown', esc); };
}
