import { t } from '../i18n';
import { html, raw } from '../ui/html';
import type { Region } from './exercise-info';

/* Diagram orisinal. Hanya sisi kiri yang digambar; sisi kanan dicerminkan. */
type Shape = [Region | null, string];
const SKIN = 'M100 8c-12 0-19 9-19 22 0 9 4 16 8 20l-1 12c-6 6-16 9-26 12-12 4-18 13-20 27l-4 34c-5 14-9 30-13 48l-8 30c-2 8-3 17 1 20s8-1 10-8l4-13 12-30c5-10 9-24 11-38l8-24c2 16 5 34 9 46 1 14-3 24-6 36-5 22-6 48-1 76l7 34c-3 14-4 30-1 46l6 36c-3 8-9 14-9 18 0 5 14 6 20 2l3-22c1-16 8-34 8-50 0-12-4-22-3-32 4-18 8-44 9-66l2-14h4z';
const FRONT: Shape[] = [
  [null, 'M92 52h8v18l-10-6z'],
  ['traps', 'M89 61 70 74l22-2z'],
  ['pec', 'M99 76c-12-3-26-1-33 6-5 8-6 20-2 27 9 8 24 9 35 2z'],
  ['adelt', 'M66 76c-10 1-17 7-20 17-1 7 0 14 2 19 5-6 10-10 15-13 0-9 2-17 3-23z'],
  ['ldelt', 'M46 93c-4 7-5 17-3 27l5-8c-2-6-2-13-2-19z'],
  ['biceps', 'M62 103c-9 4-15 16-17 30-1 8 0 15 3 17 8-4 13-15 15-27 1-8 1-15-1-20z'],
  ['brachialis', 'M44 126c-3 8-4 18-3 24l6 2c-3-8-3-18-3-26z'],
  ['forearm', 'M43 153c-7 8-11 26-17 42l8 4c8-13 15-28 16-41 0-4-3-6-7-5z'],
  ['abs', 'M99 115H87c-3 0-4 2-4 5l1 10c0 3 2 4 5 4h10zM99 137H87c-2 0-3 2-3 4v11c0 3 2 4 4 4h11zM99 159H88c-2 0-3 2-3 4v11c0 3 2 4 4 4h10zM99 181H87c0 14 4 26 12 34z'],
  ['obliques', 'M66 114c2 18 7 36 9 48l-2 26c5 3 9 8 12 13-3-20-5-50-6-82-4-3-9-4-13-5z'],
  ['hipflex', 'M74 192c4 10 12 22 22 32l-6 6c-7-9-14-20-18-30z'],
  ['quads', 'M71 200c-7 20-9 46-3 78 2 9 4 15 7 18 4-8 7-10 10-8 2 8 4 10 7 8 4-12 5-32 2-48-7-18-15-34-23-48z'],
  ['adductors', 'M93 228c-2 14 0 30 3 42l3-6v-34z'],
  ['calves', 'M71 316c-4 12-4 30 1 48l5 22c2-20 2-48-1-66-1-4-3-6-5-4zM88 320c4 10 4 26 0 40-3-12-3-28 0-40z'],
];
const BACK: Shape[] = [
  ['traps', 'M99 52h-8l-2 12-19 11c12 6 20 20 29 54z'],
  ['pdelt', 'M66 77c-11 1-18 8-21 18-1 6 0 12 2 17 7-8 15-13 23-15 1-8 0-15-4-20z'],
  ['ldelt', 'M45 95c-3 7-4 15-2 24l5-9c-2-5-3-9-3-15z'],
  ['rhomboids', 'M72 84c4 14 14 30 27 46l-1-20c-7-13-15-22-26-26z'],
  ['lats', 'M68 100c-2 24 6 46 14 62 6 4 12 8 17 12v-40c-10-14-19-27-31-34z'],
  ['triceps', 'M62 102c-10 5-17 18-18 34 0 7 1 12 3 14 3-10 6-12 8-8 6-9 9-24 9-34z'],
  ['forearm', 'M43 153c-7 8-11 26-17 42l8 4c8-13 15-28 16-41 0-4-3-6-7-5z'],
  ['obliques', 'M76 158c-1 10-2 18-3 26 6-4 10-7 13-8-2-7-6-13-10-18z'],
  ['erector', 'M99 140c-5 6-9 20-9 34 0 8 4 16 9 20z'],
  ['glutes', 'M99 196c-8-10-20-12-27-6-4 10-5 24-1 34 8 8 20 8 28 0z'],
  ['hams', 'M70 230c-4 18-3 42 2 62l6 8c3-10 5-12 8-10l5 8c5-18 8-46 7-66-9 7-19 7-28-2z'],
  ['calves', 'M72 308c-8 12-8 32-1 46 4 4 8 2 10-4 2 8 7 8 10 2 4-14 3-32-4-44-5-5-10-5-15 0z'],
];

const figure = (shapes: Shape[], x: number, primary: Region[], secondary: Region[]) => {
  const half = `<path class="skin" d="${SKIN}"/>` + shapes.map(([r, d]) =>
    `<path class="m${r && primary.includes(r) ? ' p' : r && secondary.includes(r) ? ' s' : ''}" d="${d}"/>`).join('');
  return `<g transform="translate(${x} 0)">${half}<g transform="matrix(-1 0 0 1 200 0)">${half}</g></g>`;
};

const LOWER: Region[] = ['quads', 'adductors', 'glutes', 'hams', 'calves'];

export function anatomy(primary: Region[], secondary: Region[], names: string) {
  // Perbesar ke bagian tubuh yang dilatih; bila atas dan bawah sekaligus, tampilkan utuh.
  const all = [...primary, ...secondary];
  const box = !all.some((r) => LOWER.includes(r)) ? '0 0 400 232' : all.every((r) => LOWER.includes(r) || r === 'hipflex') ? '0 176 400 244' : '0 0 400 420';
  return html`<figure class="anatomy">${raw(`<svg viewBox="${box}" aria-hidden="true">${figure(FRONT, 0, primary, secondary)}${figure(BACK, 200, primary, secondary)}</svg>`)}
    <div class="views"><span>${t('Front')}</span><span>${t('Back view')}</span></div>
    <span class="sr">${names}</span>
    <figcaption><span class="key p">${t('Primary target')}</span><span class="key s">${t('Secondary')}</span></figcaption></figure>`;
}
