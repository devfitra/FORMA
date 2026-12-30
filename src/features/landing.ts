import { locale, muscleName, t } from '../i18n';
import { languageButton } from './language';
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
      <nav aria-label="${t('Landing')}">
        <button data-act="jump" data-to="coba">${t('Try logging')}</button>
        <button data-act="jump" data-to="alur">${t('How it works')}</button>
      </nav>
      <div class="lnav-end">${languageButton()}<a class="btn small" href="${user ? '#/dashboard' : '#/masuk'}">${t(user ? 'Open app' : 'Log in')}</a></div>
    </header>
    <main>
      <section class="hero">
        <canvas aria-hidden="true"></canvas>
        <div class="hero-in">
          <p class="hero-copy">${t('Plan your training, log every set, and watch your strength grow from numbers you actually lifted.')}</p>
          <div class="row">
            <a class="btn big" href="${start}">${t('Start workout')}</a>
            ${backend.mode === 'demo' && !user && html`<button class="btn big ghost onhero" data-act="demo">${t('See it with sample data')}</button>`}
          </div>
          <h1 class="wordmark" aria-label="FORMA">${'FORMA'.split('').map((c) => html`<span aria-hidden="true">${c}</span>`)}</h1>
        </div>
      </section>

      <section class="about" aria-labelledby="about-h">
        <h2 id="about-h">${t('What is FORMA?')}</h2>
        <div>
          <p>${t('FORMA is a free web app for tracking strength and fitness training. You build workout routines, schedule sessions, log sets, reps and load, and review your history, personal records and weekly volume.')}</p>
          <p>${t('Signing in with Google is optional. FORMA only receives your name, email address and profile photo, used to create your account and recognise you. FORMA does not generate images and does not access your Gmail, Drive, contacts or other Google data.')}</p>
          <p><a href="/privacy.html">${t('Privacy Policy')}</a></p>
        </div>
      </section>

      <section id="coba" class="try">
        <div>
          <h2>${t('Lift, check, done.')}</h2>
          <p>${t('Try it here. Tap a set when you finish it and your volume adds up right away. Change the load to see the plates on the bar.')}</p>
          <div class="stepper" role="group" aria-label="${t('Load')}">
            <button data-act="load" data-d="-2.5" aria-label="${t('Remove 2.5 kg')}">−</button>
            <output id="w">60 kg</output>
            <button data-act="load" data-d="2.5" aria-label="${t('Add 2.5 kg')}">+</button>
          </div>
        </div>
        <div class="rig">
          <div class="barbell" id="bar" aria-hidden="true"></div>
          <ol class="sets">${[1, 2, 3, 4].map((i) => html`<li><button data-act="set" aria-pressed="false"><span>${t('Set {n}', { n: i })}</span><span>${t('8 reps')}</span><span class="tick">${icon('check')}</span></button></li>`)}</ol>
          <p class="total" aria-live="polite"><output id="vol">0</output> ${t('kg lifted')}</p>
        </div>
      </section>

      <section id="alur" class="flow">
        <h2>${t('From plan to record')}</h2>
        <ol>
          <li><h3>${t('Build routines')}</h3><p>${t('Pick exercises, set the number of sets and rest time. Add your own if it is not in the library.')}</p></li>
          <li><h3>${t('Schedule')}</h3><p>${t('Put a routine on the calendar. The next three always show on your dashboard.')}</p></li>
          <li><h3>${t('Train with focus')}</h3><p>${t('A distraction-free workout screen, automatic rest timer, and a draft that survives a reload.')}</p></li>
          <li><h3>${t('See your progress')}</h3><p>${t('History, personal records, and weekly volume. All from sets you logged, not estimates.')}</p></li>
        </ol>
      </section>

      <section class="muscles">
        <h2>${t('Every muscle has a place')}</h2>
        <div class="field" aria-label="${t('Muscle groups')}">${['Dada', 'Punggung', 'Kaki', 'Bahu', 'Lengan', 'Inti', 'Kardio', 'Squat', 'Deadlift', 'Bench', 'Plank', 'Pull up'].map((tag) => html`<span class="tag">${muscleName(tag)}</span>`)}</div>
      </section>

      <section class="final">
        <h2>${t('The first set is waiting.')}</h2>
        <a class="btn big dark" href="${start}">${t(user ? 'Open dashboard' : 'Create a free account')}</a>
      </section>
    </main>
    <footer><span class="logo"><img src="${logo}" alt="FORMA" width="${480}"></span><span>${t(backend.mode === 'demo' ? 'Demo mode: data stays in this browser only.' : 'Your data is saved to your account.')}</span><a href="/privacy.html">${t('Privacy Policy')}</a></footer>
  </div>`);

  const offs: (() => void)[] = [startShader($<HTMLCanvasElement>('canvas', root))];
  let weight = 60, done = 0;
  const vol = { v: 0 };
  const drawBar = () => {
    const side = plates(weight).map(([kg, h]) => `<i style="height:${h}%" data-kg="${kg}"></i>`);
    $('#bar', root).innerHTML = `<b></b><span class="plates">${[...side].reverse().join('')}</span><em></em><span class="plates">${side.join('')}</span><b></b>`;
    $('#w', root).textContent = `${weight.toLocaleString(locale())} kg`;
  };
  const tally = () => gsap.to(vol, {
    v: done * 8 * weight, duration: reducedMotion() ? 0 : 0.5,
    onUpdate: () => { $('#vol', root).textContent = Math.round(vol.v).toLocaleString(locale()); },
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
