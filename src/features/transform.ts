/** Bagian landing: figur yang berkembang mengikuti gulir. Gambar vektor buatan sendiri. */
import { t } from '../i18n';
import { $, $$, html, raw, reducedMotion } from '../ui/html';

// Tahapan mengikuti gambaran umum riset latihan beban; hasil tiap orang berbeda.
const stages = () => [
  { when: t('Week 0'), title: t('Starting point'), body: t('An untrained body. Nothing to prove yet, just a first session to write down.'), app: t('In FORMA: build a routine and log your first sets.') },
  { when: t('Months 1–2'), title: t('Stronger first'), body: t('Loads climb quickly, mostly because your nervous system learns the movement. Size changes are still small.'), app: t('In FORMA: beat the "last time" numbers on each exercise.') },
  { when: t('Months 3–6'), title: t('It starts to show'), body: t('With steady training, food and sleep, muscles look fuller and others may notice.'), app: t('In FORMA: watch personal records and weekly volume rise.') },
  { when: t('Months 9–12+'), title: t('Built by consistency'), body: t('A clearly trained physique. Growth slows from here, so patience and progressive load matter more.'), app: t('In FORMA: a year of history shows what actually worked.') },
];
const LEVEL = [0, 0.22, 0.6, 1];
type P = [number, number];
const mix = (a: number, b: number, p: number) => a + (b - a) * p;

/** Kurva halus tertutup melewati semua titik (Catmull-Rom). */
function smooth(pts: P[]) {
  const n = pts.length, at = (i: number) => pts[(i + n) % n]!;
  let d = `M${at(0)[0].toFixed(1)} ${at(0)[1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
  }
  return d + 'Z';
}

function shapes(p: number) {
  const m = (a: number, b: number) => mix(a, b, p);
  const R = (dx: number, y: number): P => [150 + dx, y];
  const L = ([x, y]: P): P => [300 - x, y];
  const sw = m(40, 70), nw = m(11, 18);
  const half: P[] = [R(nw, 62), R(nw, 80), R(nw + m(11, 20), m(93, 86)), R(sw, m(104, 100)), R(sw + m(3, 11), 124), R(m(50, 85), 162), R(m(52, 80), 200),
    R(m(60, 91), 228), R(m(62, 82), 284), R(m(65, 86), 306), R(m(56, 74), 312), R(m(51, 67), 286), R(m(42, 58), 232), R(m(39, 55), 202), R(m(34, 46), 164), R(m(29, 40), 134),
    R(m(29, 44), 156), R(m(26, 30), 214), R(m(32, 36), 250), R(m(33, 50), 302), R(m(23, 31), 374), R(m(26, 39), 406), R(m(16, 20), 468), R(31, 494), R(9, 494),
    R(8, 468), R(m(9, 6), 412), R(8, 374), R(m(10, 3), 304)];
  const body = smooth([R(0, 60), ...half, R(0, 268), ...half.map(L).reverse()]);
  const pair = (pts: P[]) => smooth(pts) + smooth(pts.map(L).reverse());
  const oval = (cx: number, cy: number, rx: number, ry: number) => pair([R(cx, cy - ry), R(cx + rx, cy), R(cx, cy + ry), R(cx - rx, cy)]);
  const muscles = [
    pair([R(3, 106), R(m(22, 36), 103), R(m(31, 50), 118), R(m(24, 40), m(132, 142)), R(3, m(134, 140))]),
    pair([R(sw - m(13, 23), 103), R(sw - 2, 108), R(sw + m(0, 7), 126), R(sw - m(6, 9), m(134, 143)), R(sw - m(13, 24), 121)]),
    oval(m(43, 65), 170, m(4, 13), m(20, 29)),
    oval(m(50, 72), 236, m(3.5, 9), m(22, 30)),
    pair([R(nw - 2, 80), R(nw + m(8, 18), m(94, 90)), R(3, 99)]),
    oval(m(19, 25), 320, m(7, 18), m(36, 48)),
    oval(m(17, 21), 408, m(4, 11), m(18, 28)),
  ];
  const abs = [150, 170, 190].map((y) => pair([R(2.5, y), R(m(11, 15), y + 1), R(m(11, 14), y + 14), R(2.5, y + 15)])).join('')
    + pair([R(m(19, 22), 156), R(m(24, 28), 170), R(m(20, 23), 224), R(m(14, 17), 232)]);
  return { body, muscles: muscles.join(''), abs };
}

export function transformSection() {
  const s = stages();
  return html`<section id="progres" class="grow" aria-labelledby="grow-h">
    <div class="grow-pin">
      <div class="grow-text">
        <h2 id="grow-h">${t('Built one set at a time')}</h2>
        <ol class="grow-steps">${s.map((x, i) => html`<li class="${i === 0 ? 'on' : ''}"><p class="when">${x.when}</p><h3>${x.title}</h3><p>${x.body}</p><p class="inapp">${x.app}</p></li>`)}</ol>
        <div class="grow-rail">${s.map((x, i) => html`<button data-act="stage" data-i="${i}" ${i === 0 ? 'aria-current="step"' : ''}><i></i>${x.when}</button>`)}</div>
        <p class="grow-note">${t('An illustration, not a promise. Results depend on training, food, sleep, age and genetics.')}</p>
      </div>
      <div class="grow-figure">${raw(`<svg viewBox="30 0 240 505" aria-hidden="true"><ellipse class="floor" cx="150" cy="496" rx="100" ry="8"/><ellipse class="skin" cx="150" cy="40" rx="21" ry="27"/><path class="skin" id="g-body"/><path class="mus" id="g-mus"/><path class="mus" id="g-abs"/></svg>`)}</div>
    </div>
  </section>`;
}

export function startTransform(root: HTMLElement) {
  const section = $<HTMLElement>('.grow', root);
  const [body, mus, abs] = ['#g-body', '#g-mus', '#g-abs'].map((q) => section.querySelector<SVGPathElement>(q)!);
  const items = $$('.grow-steps li', section), marks = $$('.grow-rail button', section);
  let frame = 0;
  const span = () => section.offsetHeight - innerHeight;
  const update = () => {
    frame = 0;
    const at = Math.min(1, Math.max(0, -section.getBoundingClientRect().top / span())) * 3; // 0..3
    const stage = Math.round(at), lo = Math.floor(at), hi = Math.min(3, lo + 1);
    const p = reducedMotion() ? LEVEL[stage]! : mix(LEVEL[lo]!, LEVEL[hi]!, at - lo);
    const d = shapes(p);
    body!.setAttribute('d', d.body);
    mus!.setAttribute('d', d.muscles);
    abs!.setAttribute('d', d.abs);
    mus!.style.opacity = String(mix(0.14, 1, p));
    abs!.style.opacity = String(p * p);
    items.forEach((li, i) => li.classList.toggle('on', i === stage));
    marks.forEach((b, i) => (i === stage ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  };
  const queue = () => { frame ||= requestAnimationFrame(update); };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  update();
  return {
    go: (i: number) => scrollTo({ top: scrollY + section.getBoundingClientRect().top + (span() * i) / 3, behavior: reducedMotion() ? 'auto' : 'smooth' }),
    stop: () => { removeEventListener('scroll', queue); removeEventListener('resize', queue); cancelAnimationFrame(frame); },
  };
}
