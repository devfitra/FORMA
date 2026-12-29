import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import logo from '../assets/logo.png';
import { backend } from '../data';
import { $, $$, html, mount, onAct, reducedMotion } from '../ui/html';
import { icon } from '../ui/icons';
import { startShader } from '../ui/shader';
import { startDemoData } from './auth';

gsap.registerPlugin(ScrollTrigger);

const PLATES: [number, number][] = [[20, 100], [15, 86], [10, 70], [5, 54], [2.5, 42], [1.25, 34]];
/** Susunan plat per sisi untuk bar 20 kg. */
function plates(total: number) {
  let side = (total - 20) / 2;
  const out: [number, number][] = [];
  for (const p of PLATES) while (side >= p[0]) { out.push(p); side -= p[0]; }
  return out;
}

export async function landing(root: HTMLElement) {
  const user = await backend.currentUser();
  const start = user ? '#/dashboard' : '#/daftar';
  mount(root, html`
  <div class="landing">
    <header class="lnav">
      <a class="logo" href="#/"><img src="${logo}" alt="FORMA" width="${480}"></a>
      <nav aria-label="Beranda">
        <button data-act="jump" data-to="coba">Coba catat</button>
        <button data-act="jump" data-to="alur">Cara kerja</button>
      </nav>
      <a class="btn small" href="${user ? '#/dashboard' : '#/masuk'}">${user ? 'Buka aplikasi' : 'Masuk'}</a>
    </header>
    <main>
      <section class="hero">
        <canvas aria-hidden="true"></canvas>
        <div class="hero-in">
          <p class="hero-copy">Rencanakan latihan, catat setiap set, dan lihat kekuatanmu bertambah dari angka yang benar-benar kamu angkat.</p>
          <div class="row">
            <a class="btn big" href="${start}">Mulai latihan</a>
            ${backend.mode === 'demo' && !user && html`<button class="btn big ghost onhero" data-act="demo">Lihat dengan data contoh</button>`}
          </div>
          <h1 class="wordmark" aria-label="FORMA">${'FORMA'.split('').map((c) => html`<span aria-hidden="true">${c}</span>`)}</h1>
        </div>
      </section>

      <section id="coba" class="try">
        <div>
          <h2>Angkat, centang, selesai.</h2>
          <p>Coba di sini. Ketuk sebuah set setelah “selesai” dan volume latihanmu langsung terhitung. Ubah beban untuk melihat plat di bar.</p>
          <div class="stepper" role="group" aria-label="Beban">
            <button data-act="load" data-d="-2.5" aria-label="Kurangi 2,5 kg">−</button>
            <output id="w">60 kg</output>
            <button data-act="load" data-d="2.5" aria-label="Tambah 2,5 kg">+</button>
          </div>
        </div>
        <div class="rig">
          <div class="barbell" id="bar" aria-hidden="true"></div>
          <ol class="sets">${[1, 2, 3, 4].map((i) => html`<li><button data-act="set" aria-pressed="false"><span>Set ${i}</span><span>8 repetisi</span><span class="tick">${icon('check')}</span></button></li>`)}</ol>
          <p class="total" aria-live="polite"><output id="vol">0</output> kg terangkat</p>
        </div>
      </section>

      <section id="alur" class="flow">
        <h2>Dari rencana ke rekor</h2>
        <ol>
          <li><h3>Susun rutinitas</h3><p>Pilih latihan, tentukan jumlah set dan waktu istirahat. Buat latihan sendiri bila belum ada di pustaka.</p></li>
          <li><h3>Jadwalkan</h3><p>Taruh rutinitas di kalender. Tiga jadwal terdekat selalu terlihat di dashboard.</p></li>
          <li><h3>Latihan dengan fokus</h3><p>Layar latihan tanpa gangguan, timer istirahat otomatis, dan draf yang tetap ada walau halaman dimuat ulang.</p></li>
          <li><h3>Lihat perkembangan</h3><p>Riwayat, rekor pribadi, dan volume mingguan. Semuanya dari set yang kamu catat, bukan perkiraan.</p></li>
        </ol>
      </section>

      <section class="muscles">
        <h2>Semua otot punya tempat</h2>
        <div class="field" aria-label="Kelompok otot">${['Dada', 'Punggung', 'Kaki', 'Bahu', 'Lengan', 'Inti', 'Kardio', 'Squat', 'Deadlift', 'Bench', 'Plank', 'Pull up'].map((t) => html`<span class="tag">${t}</span>`)}</div>
      </section>

      <section class="final">
        <h2>Set pertama menunggu.</h2>
        <a class="btn big dark" href="${start}">${user ? 'Buka dashboard' : 'Buat akun gratis'}</a>
      </section>
    </main>
    <footer><span class="logo"><img src="${logo}" alt="FORMA" width="${480}"></span><span>${backend.mode === 'demo' ? 'Mode demo: data tersimpan hanya di browser ini.' : 'Data tersimpan di akunmu.'}</span><a href="/privacy.html">Kebijakan Privasi</a></footer>
  </div>`);

  const offs: (() => void)[] = [startShader($<HTMLCanvasElement>('canvas', root))];
  let weight = 60, done = 0;
  const vol = { v: 0 };
  const drawBar = () => {
    const side = plates(weight).map(([kg, h]) => `<i style="height:${h}%" data-kg="${kg}"></i>`);
    $('#bar', root).innerHTML = `<b></b><span class="plates">${[...side].reverse().join('')}</span><em></em><span class="plates">${side.join('')}</span><b></b>`;
    $('#w', root).textContent = `${weight.toLocaleString('id-ID')} kg`;
  };
  const tally = () => gsap.to(vol, {
    v: done * 8 * weight, duration: reducedMotion() ? 0 : 0.5,
    onUpdate: () => { $('#vol', root).textContent = Math.round(vol.v).toLocaleString('id-ID'); },
  });
  drawBar();
  offs.push(onAct(root, {
    load: (b) => { weight = Math.min(180, Math.max(20, weight + Number(b.dataset.d))); drawBar(); tally(); },
    set: (b) => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      done += on ? 1 : -1;
      tally();
    },
    jump: (b) => document.getElementById(b.dataset.to!)!.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' }),
    demo: () => void startDemoData(),
  }));

  // Wordmark: lebar huruf "mengencang" di dekat kursor (sumbu wdth font variabel).
  const letters = $$<HTMLSpanElement>('.wordmark span', root);
  const stretch = (e: PointerEvent) => {
    for (const l of letters) {
      const r = l.getBoundingClientRect();
      const d = Math.min(1, Math.abs(e.clientX - (r.left + r.width / 2)) / (innerWidth * 0.45));
      l.style.fontVariationSettings = `'wdth' ${Math.round(125 - d * 63)}, 'wght' 900`;
    }
  };
  // Tag pegas: menghindari kursor lalu kembali.
  const field = $('.field', root);
  const tags = $$('.tag', field);
  const push = (e: PointerEvent) => {
    for (const t of tags) {
      const r = t.getBoundingClientRect();
      const x = r.left + r.width / 2 - (Number(gsap.getProperty(t, 'x')) || 0) - e.clientX;
      const y = r.top + r.height / 2 - (Number(gsap.getProperty(t, 'y')) || 0) - e.clientY;
      const d = Math.hypot(x, y) || 1, f = Math.max(0, 1 - d / 190) * 110;
      gsap.to(t, { x: (x / d) * f, y: (y / d) * f, rotate: (x / d) * f * 0.15, duration: f ? 0.3 : 1.1, ease: f ? 'power3.out' : 'elastic.out(1,0.3)', overwrite: true });
    }
  };
  const release = () => tags.forEach((t) => gsap.to(t, { x: 0, y: 0, rotate: 0, duration: 1.1, ease: 'elastic.out(1,0.3)', overwrite: true }));

  if (!reducedMotion()) {
    addEventListener('pointermove', stretch, { passive: true });
    field.addEventListener('pointermove', push);
    field.addEventListener('pointerleave', release);
    const lenis = new Lenis();
    const tick = (t: number) => lenis.raf(t * 1000);
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(tick);
    const ctx = gsap.context(() => {
      gsap.from('.wordmark span', { yPercent: 105, duration: 1.1, ease: 'expo.out', stagger: 0.07 });
      gsap.to('.wordmark', { yPercent: 28, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    }, root);
    offs.push(() => { removeEventListener('pointermove', stretch); gsap.ticker.remove(tick); lenis.destroy(); ctx.revert(); });
  }
  return () => offs.forEach((f) => f());
}
