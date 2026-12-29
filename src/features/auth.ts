import { t } from '../i18n';
import { languageButton } from './language';
import appIcon from '../assets/app-icon.png';
import { backend } from '../data';
import { seedDemo } from './seed';
import { $, html, mount } from '../ui/html';
import { errorText, toast } from '../ui/feedback';
import { startShader } from '../ui/shader';
import { go } from '../ui/router';

export async function startDemoData() {
  try {
    await seedDemo();
    toast(t('Sample account ready. All numbers here are example data.'));
    go('#/dashboard');
  } catch (e) { toast(errorText(e), 'error'); }
}

export function auth(root: HTMLElement, mode: 'masuk' | 'daftar') {
  const signup = mode === 'daftar';
  mount(root, html`<main class="authpage">
    <div class="auth-art"><canvas aria-hidden="true"></canvas><p>${t('Every set logged.')}<br>${t('Every gain visible.')}</p></div>
    <form class="auth-form" novalidate>
      ${languageButton()}
      <a class="auth-brand" href="#/" aria-label="${t('FORMA home')}"><img src="${appIcon}" alt="" width="84" height="84"></a>
      <h1>${t(signup ? 'Create account' : 'Log in')}</h1>
      ${signup && html`<label>${t('Display name')}<input name="name" autocomplete="nickname" maxlength="60" required></label>`}
      <label>${t('Email')}<input name="email" type="email" autocomplete="email" required></label>
      <label>${t('Password')}<input name="password" type="password" minlength="8" autocomplete="${signup ? 'new-password' : 'current-password'}" required></label>
      ${!signup && backend.requestPasswordReset && html`<p class="forgot"><a href="#/lupa">${t('Forgot password?')}</a></p>`}
      <p class="error" role="alert"></p>
      <button class="btn big" type="submit">${t(signup ? 'Create account' : 'Log in')}</button>
      ${backend.signInWithGoogle && html`<p class="or">${t('or')}</p><button class="btn big google" type="button"><img src="/google-g.png" alt="" width="40" height="40">${t('Continue with Google')}</button>`}
      <p>${t(signup ? 'Already have an account?' : 'New here?')} <a href="${signup ? '#/masuk' : '#/daftar'}">${t(signup ? 'Log in' : 'Sign up')}</a></p>
      ${backend.mode === 'demo' && html`<p class="note">${t('Demo mode: your account and data stay in this browser. Do not use a real password.')}</p>`}
    </form>
  </main>`);
  const stop = startShader($<HTMLCanvasElement>('canvas', root));
  const form = $<HTMLFormElement>('form', root);
  const g = form.querySelector<HTMLImageElement>('.google img');
  g?.addEventListener('error', () => g.remove()); // file logo belum dipasang: tombol tetap teks
  form.querySelector<HTMLButtonElement>('.google')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    btn.disabled = true;
    try { await backend.signInWithGoogle!(); } catch (e) { $('.error', form).textContent = errorText(e); btn.disabled = false; }
  });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(form);
    const [email, password, name] = ['email', 'password', 'name'].map((k) => String(f.get(k) ?? '')) as [string, string, string];
    const err = $('.error', form), btn = $<HTMLButtonElement>('button[type=submit]', form);
    err.textContent = !/^\S+@\S+\.\S+$/.test(email) ? t('Enter a valid email.')
      : password.length < 8 ? t('Password must be at least 8 characters.')
      : signup && !name.trim() ? t('Enter a display name.') : '';
    if (err.textContent) return;
    btn.disabled = true;
    try {
      const res = signup ? await backend.signUp(email, password, name) : await backend.signIn(email, password);
      if (res === 'confirm_email') { toast(t('Check your email to confirm your account, then log in.')); go('#/masuk'); }
      else go('#/dashboard');
    } catch (e) { err.textContent = errorText(e); btn.disabled = false; }
  });
  return stop;
}

/** Minta tautan reset ('lupa') atau simpan kata sandi baru ('sandi-baru'). */
export function recovery(root: HTMLElement, mode: 'lupa' | 'sandi-baru') {
  const ask = mode === 'lupa';
  mount(root, html`<main class="authpage">
    <div class="auth-art"><canvas aria-hidden="true"></canvas><p>${t('Every set logged.')}<br>${t('Every gain visible.')}</p></div>
    <form class="auth-form" novalidate>
      ${languageButton()}
      <a class="auth-brand" href="#/" aria-label="${t('FORMA home')}"><img src="${appIcon}" alt="" width="84" height="84"></a>
      <h1>${t(ask ? 'Forgot password' : 'New password')}</h1>
      ${ask ? html`<p>${t('We will email you a link to set a new password.')}</p>
        <label>${t('Email')}<input name="email" type="email" autocomplete="email" required></label>`
      : html`<label>${t('New password')}<input name="password" type="password" minlength="8" autocomplete="new-password" required></label>
        <label>${t('Repeat password')}<input name="repeat" type="password" minlength="8" autocomplete="new-password" required></label>`}
      <p class="error" role="alert"></p>
      <button class="btn big" type="submit">${t(ask ? 'Send link' : 'Save password')}</button>
      <p><a href="${ask ? '#/masuk' : '#/dashboard'}">${t(ask ? 'Back to log in' : 'Cancel')}</a></p>
    </form>
  </main>`);
  const stop = startShader($<HTMLCanvasElement>('canvas', root));
  const form = $<HTMLFormElement>('form', root);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(form), value = (k: string) => String(f.get(k) ?? '');
    const err = $('.error', form), btn = $<HTMLButtonElement>('button[type=submit]', form);
    err.textContent = ask
      ? (/^\S+@\S+\.\S+$/.test(value('email')) ? '' : t('Enter a valid email.'))
      : value('password').length < 8 ? t('Password must be at least 8 characters.')
      : value('password') !== value('repeat') ? t('The passwords do not match.') : '';
    if (err.textContent) return;
    btn.disabled = true;
    try {
      if (ask) {
        await backend.requestPasswordReset!(value('email'));
        toast(t('If that email is registered, the link is on its way. Open it in this browser.'));
        go('#/masuk');
      } else {
        await backend.updatePassword!(value('password'));
        toast(t('Password changed.'));
        go('#/dashboard');
      }
    } catch (e) { err.textContent = errorText(e); btn.disabled = false; }
  });
  return stop;
}
