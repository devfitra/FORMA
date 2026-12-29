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
    toast('Akun contoh siap. Semua angka di sini hanya data contoh.');
    go('#/dashboard');
  } catch (e) { toast(errorText(e), 'error'); }
}

export function auth(root: HTMLElement, mode: 'masuk' | 'daftar') {
  const signup = mode === 'daftar';
  mount(root, html`<main class="authpage">
    <div class="auth-art"><canvas aria-hidden="true"></canvas><p>Setiap set tercatat.<br>Setiap kemajuan terlihat.</p></div>
    <form class="auth-form" novalidate>
      <a class="auth-brand" href="#/" aria-label="Beranda FORMA"><img src="${appIcon}" alt="" width="84" height="84"></a>
      <h1>${signup ? 'Buat akun' : 'Masuk'}</h1>
      ${signup && html`<label>Nama tampilan<input name="name" autocomplete="nickname" maxlength="60" required></label>`}
      <label>Email<input name="email" type="email" autocomplete="email" required></label>
      <label>Kata sandi<input name="password" type="password" minlength="8" autocomplete="${signup ? 'new-password' : 'current-password'}" required></label>
      ${!signup && backend.requestPasswordReset && html`<p class="forgot"><a href="#/lupa">Lupa kata sandi?</a></p>`}
      <p class="error" role="alert"></p>
      <button class="btn big" type="submit">${signup ? 'Buat akun' : 'Masuk'}</button>
      ${backend.signInWithGoogle && html`<p class="or">atau</p><button class="btn big google" type="button"><img src="/google-g.png" alt="" width="40" height="40">Lanjutkan dengan Google</button>`}
      <p>${signup ? 'Sudah punya akun?' : 'Belum punya akun?'} <a href="${signup ? '#/masuk' : '#/daftar'}">${signup ? 'Masuk' : 'Daftar'}</a></p>
      ${backend.mode === 'demo' && html`<p class="note">Mode demo: akun dan datamu hanya tersimpan di browser ini. Jangan pakai kata sandi asli.</p>`}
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
    err.textContent = !/^\S+@\S+\.\S+$/.test(email) ? 'Isi email yang valid.'
      : password.length < 8 ? 'Kata sandi minimal 8 karakter.'
      : signup && !name.trim() ? 'Isi nama tampilan.' : '';
    if (err.textContent) return;
    btn.disabled = true;
    try {
      const res = signup ? await backend.signUp(email, password, name) : await backend.signIn(email, password);
      if (res === 'confirm_email') { toast('Cek emailmu untuk mengonfirmasi akun, lalu masuk.'); go('#/masuk'); }
      else go('#/dashboard');
    } catch (e) { err.textContent = errorText(e); btn.disabled = false; }
  });
  return stop;
}

/** Minta tautan reset ('lupa') atau simpan kata sandi baru ('sandi-baru'). */
export function recovery(root: HTMLElement, mode: 'lupa' | 'sandi-baru') {
  const ask = mode === 'lupa';
  mount(root, html`<main class="authpage">
    <div class="auth-art"><canvas aria-hidden="true"></canvas><p>Setiap set tercatat.<br>Setiap kemajuan terlihat.</p></div>
    <form class="auth-form" novalidate>
      <a class="auth-brand" href="#/" aria-label="Beranda FORMA"><img src="${appIcon}" alt="" width="84" height="84"></a>
      <h1>${ask ? 'Lupa kata sandi' : 'Kata sandi baru'}</h1>
      ${ask ? html`<p>Kami kirim tautan ke emailmu untuk membuat kata sandi baru.</p>
        <label>Email<input name="email" type="email" autocomplete="email" required></label>`
      : html`<label>Kata sandi baru<input name="password" type="password" minlength="8" autocomplete="new-password" required></label>
        <label>Ulangi kata sandi<input name="repeat" type="password" minlength="8" autocomplete="new-password" required></label>`}
      <p class="error" role="alert"></p>
      <button class="btn big" type="submit">${ask ? 'Kirim tautan' : 'Simpan kata sandi'}</button>
      <p><a href="${ask ? '#/masuk' : '#/dashboard'}">${ask ? 'Kembali ke Masuk' : 'Batal'}</a></p>
    </form>
  </main>`);
  const stop = startShader($<HTMLCanvasElement>('canvas', root));
  const form = $<HTMLFormElement>('form', root);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(form), value = (k: string) => String(f.get(k) ?? '');
    const err = $('.error', form), btn = $<HTMLButtonElement>('button[type=submit]', form);
    err.textContent = ask
      ? (/^\S+@\S+\.\S+$/.test(value('email')) ? '' : 'Isi email yang valid.')
      : value('password').length < 8 ? 'Kata sandi minimal 8 karakter.'
      : value('password') !== value('repeat') ? 'Kedua kata sandi belum sama.' : '';
    if (err.textContent) return;
    btn.disabled = true;
    try {
      if (ask) {
        await backend.requestPasswordReset!(value('email'));
        toast('Jika email itu terdaftar, tautannya sudah dikirim. Buka di browser ini.');
        go('#/masuk');
      } else {
        await backend.updatePassword!(value('password'));
        toast('Kata sandi berhasil diganti.');
        go('#/dashboard');
      }
    } catch (e) { err.textContent = errorText(e); btn.disabled = false; }
  });
  return stop;
}
