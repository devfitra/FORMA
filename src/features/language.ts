import { LANGS, type Lang, lang, setLang, t } from '../i18n';
import { WORLD_DOTS } from '../i18n/world';
import { dialog, toast } from '../ui/feedback';
import { html, raw } from '../ui/html';
import { icon } from '../ui/icons';

/** Bendera dalam viewBox 60×60, dipotong bulat oleh CSS. */
const star = (x: number, y: number, r: number) =>
  `<path fill="#ffde00" d="M${Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2, k = i % 2 ? r * 0.4 : r;
    return `${(x + k * Math.cos(a)).toFixed(1)} ${(y + k * Math.sin(a)).toFixed(1)}`;
  }).join('L')}Z"/>`;
const FLAGS: Record<Lang, string> = {
  en: `<path fill="#fff" d="M0 0h60v60H0z"/><path stroke="#b22234" stroke-width="4.62" d="${[0, 1, 2, 3, 4, 5, 6].map((i) => `M0 ${2.31 + i * 9.23}h60`).join('')}"/><path fill="#3c3b6e" d="M0 0h32v32.3H0z"/>
    <path stroke="#fff" stroke-width="2.4" stroke-linecap="round" d="${[0, 1, 2, 3, 4].flatMap((r) => [0, 1, 2, 3, 4].map((c) => `M${5 + c * 5.8 + (r % 2) * 2} ${5 + r * 5.8}h0`)).join('')}"/>`,
  id: '<path fill="#fff" d="M0 0h60v60H0z"/><path fill="#e70011" d="M0 0h60v30H0z"/>',
  es: '<path fill="#aa151b" d="M0 0h60v60H0z"/><path fill="#f1bf00" d="M0 15h60v30H0z"/>',
  ja: '<path fill="#fff" d="M0 0h60v60H0z"/><circle cx="30" cy="30" r="16" fill="#bc002d"/>',
  zh: `<path fill="#de2910" d="M0 0h60v60H0z"/>${star(18, 20, 10)}${star(33, 10, 3.5)}${star(39, 17, 3.5)}${star(39, 26, 3.5)}${star(33, 33, 3.5)}`,
};
const flag = (code: Lang) => raw(`<svg viewBox="0 0 60 60" aria-hidden="true">${FLAGS[code]}</svg>`);

/** Tombol pembuka peta bahasa; diklik ditangani satu listener di main.ts. */
export const languageButton = () => html`<button type="button" class="langbtn" data-lang-open aria-label="${t('Language')}">${icon('globe')}<span>${lang().toUpperCase()}</span></button>`;

export function openLanguage() {
  const d = dialog(t('Choose your language'), html`<p class="langlead">${t('In your language.')}</p>
    <div class="worldmap">
      <svg class="dots" viewBox="0 0 360 136" aria-hidden="true"><path d="${WORLD_DOTS}"/></svg>
      ${LANGS.map((l) => html`<button type="button" class="flag at-${l.code}" data-code="${l.code}" aria-pressed="${l.code === lang()}" lang="${l.locale}">
        <i>${flag(l.code)}</i><span>${l.name}</span></button>`)}
    </div>`);
  d.el.classList.add('langdialog');
  d.el.addEventListener('click', (e) => {
    const code = (e.target as Element).closest<HTMLElement>('[data-code]')?.dataset.code as Lang | undefined;
    if (!code) return;
    const changed = code !== lang();
    setLang(code);
    d.close();
    if (!changed) return;
    dispatchEvent(new HashChangeEvent('hashchange')); // gambar ulang halaman dengan bahasa baru
    toast(t('Language changed.'));
  });
}
