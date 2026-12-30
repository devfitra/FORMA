import { openLanguage } from './features/language';
import { locale, t } from './i18n';
import logoMark from './assets/logo-mark.png';
import logo from './assets/logo.png';
import './styles/app.css';
import './styles/motion.css';
import { applyTheme, data, resetStore } from './app/store';
import { backend } from './data';
import { analytics } from './features/analytics';
import { auth, recovery } from './features/auth';
import { calendar } from './features/calendar';
import { dashboard } from './features/dashboard';
import { landing } from './features/landing';
import { library } from './features/library';
import { planner } from './features/planner';
import { profile, settings } from './features/settings';
import { workout } from './features/workout';
import { accountMenu, wireAccountMenu } from './ui/account';
import { errorText, toast } from './ui/feedback';
import { $, html, mount } from './ui/html';
import { icon } from './ui/icons';
import { go } from './ui/router';

type Cleanup = () => void;
type View = (el: HTMLElement, param?: string) => Promise<Cleanup>;
const PAGES: Record<string, { view: View; label: string; icon: Parameters<typeof icon>[0] }> = {
  dashboard: { view: dashboard, label: 'Dashboard', icon: 'home' },
  rutinitas: { view: planner, label: 'Routines', icon: 'plan' },
  pustaka: { view: library, label: 'Library', icon: 'library' },
  kalender: { view: calendar, label: 'Calendar', icon: 'calendar' },
  analitik: { view: analytics, label: 'Analytics', icon: 'chart' },
  profil: { view: profile, label: 'Profile', icon: 'user' },
  pengaturan: { view: settings, label: 'Settings', icon: 'settings' },
};

// Menu utama (sidebar dan navbar HP). Profil & Pengaturan ada di tombol akun.
const NAV = ['dashboard', 'rutinitas', 'pustaka', 'kalender', 'analitik'];

const app = document.getElementById('app')!;
let cleanup: Cleanup = () => undefined;
let turn = 0, lastPath = '', lastUser = '';

async function render() {
  const mine = ++turn;
  document.documentElement.lang = locale();
  const [, page = '', param] = location.hash.split('/');
  const samePage = location.hash === lastPath;
  const scroll = samePage ? scrollY : 0;
  lastPath = location.hash;
  cleanup();
  cleanup = () => undefined;
  document.querySelectorAll('dialog').forEach((d) => d.close());
  // Setiap tampilan punya node sendiri sehingga listener lama ikut terbuang.
  const root = document.createElement('div');
  let next: Cleanup = () => undefined;
  try {
    const user = await backend.currentUser();
    if ((user?.id ?? '') !== lastUser) { lastUser = user?.id ?? ''; resetStore(); }
    if (mine !== turn) return;
    if (page === 'lupa' && (user || !backend.requestPasswordReset)) return go(user ? '#/dashboard' : '#/masuk');
    if (page === 'sandi-baru' && (!user || !backend.updatePassword)) return go('#/masuk');
    const isPrivate = page === 'latihan' || page in PAGES;
    if (isPrivate && !user) return go('#/masuk');
    if ((page === 'masuk' || page === 'daftar') && user) return go('#/dashboard');
    if (user) applyTheme((await data()).profile.theme);

    if (!isPrivate) {
      document.documentElement.dataset.theme = 'dark';
      app.replaceChildren(root);
      next = page === 'masuk' || page === 'daftar' ? auth(root, page)
        : page === 'lupa' || page === 'sandi-baru' ? recovery(root, page) : await landing(root);
    } else if (page === 'latihan') {
      app.replaceChildren(root);
      next = await workout(root); // shell fokus tanpa navigasi utama
    } else {
      const name = (await data()).profile.display_name;
      const links = (short: boolean) => NAV.map((id) => {
        const p = PAGES[id]!, label = t(short && id === 'dashboard' ? 'Home' : p.label);
        return html`<a href="#/${id}" aria-label="${label}" ${id === page ? 'aria-current="page"' : ''}>${icon(p.icon)}<span>${label}</span></a>`;
      });
      mount(root, html`<div class="shell"><aside class="side"><a class="logo" href="#/"><img src="${logo}" alt="FORMA" width="${480}"></a>
        <nav aria-label="${t('Main')}">${links(false)}</nav>${accountMenu(name, page, 'side')}</aside>
        <main id="main" tabindex="-1"><header class="topbar"><a class="logo" href="#/"><img src="${logoMark}" alt="" width="${192}">FORMA</a>${accountMenu(name, page, 'top')}</header>
        ${backend.mode === 'demo' && html`<p class="demo-note">${t('Demo mode: data is stored only in this browser.')}</p>`}<div class="page"></div></main>
        <nav class="dock" aria-label="${t('Main')}">${links(true)}</nav></div>`);
      app.replaceChildren(root);
      if (!samePage) $('.page', root).classList.add('enter');
      const unwire = wireAccountMenu(root);
      try {
        const view = await PAGES[page]!.view($('.page', root), param);
        next = () => { unwire(); view(); };
      } catch (e) { unwire(); throw e; }
      if (!samePage) $('#main', root).focus({ preventScroll: true });
    }
  } catch (e) {
    mount(root, html`<main class="focus"><h1>${t('This page could not load')}</h1><p>${errorText(e)}</p><button class="btn" onclick="location.reload()">${t('Reload')}</button></main>`);
    app.replaceChildren(root);
  }
  if (mine !== turn) return next();
  cleanup = next;
  scrollTo(0, scroll);
}
/** Kembali dari Google atau tautan email: tunggu sesi terbentuk, lalu bersihkan alamat. */
async function boot() {
  const query = new URLSearchParams(location.search);
  if (query.has('reset')) {
    const failed = query.has('error') || location.hash.includes('error=');
    const user = await backend.currentUser().catch(() => null);
    const ok = user && !failed;
    history.replaceState(null, '', location.pathname + (ok ? '#/sandi-baru' : '#/lupa'));
    if (!ok) toast(t('That link is not valid. Request a new one and open it in the same browser.'), 'error');
  } else if (query.has('masuk') || query.has('code')) {
    // 'code' saja: Supabase jatuh ke Site URL sehingga penanda ?masuk hilang.
    const user = await backend.currentUser().catch(() => null);
    history.replaceState(null, '', location.pathname + (user ? '#/dashboard' : '#/masuk'));
    if (!user) toast(t('Google sign-in did not complete. Try again.'), 'error');
  }
  addEventListener('hashchange', () => void render());
  document.addEventListener('click', (e) => { if ((e.target as Element).closest('[data-lang-open]')) openLanguage(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => void render());
  await render();
  await hideSplash();
}
/** Splash tampil minimal 1,2 detik agar tidak sekadar berkedip, lalu memudar. */
async function hideSplash() {
  const splash = document.getElementById('splash');
  if (!splash) return;
  await new Promise((done) => setTimeout(done, Math.max(0, 1200 - performance.now())));
  splash.classList.add('out');
  setTimeout(() => splash.remove(), 450);
}
void boot();
