import { raw } from './html';
const paths = {
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9S14.6 18.4 12 21c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>',
  home: '<path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z"/>',
  plan: '<path d="M2 12h3m14 0h3M5 7v10m3-12v14m8-14v14m3-12v10M8 12h8"/>',
  library: '<path d="M4 4h6v16H4zM14 4h6v7h-6zM14 15h6v5h-6z"/>',
  calendar: '<path d="M4 6h16v14H4zM4 10h16M8 3v5m8-5v5"/>',
  chart: '<path d="M4 20V11m6 9V4m6 16v-7m5 7H2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',
  play: '<path d="M7 5v14l11-7z"/>', plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="m5 12 5 5 9-11"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>', left: '<path d="m15 5-7 7 7 7"/>', right: '<path d="m9 5 7 7-7 7"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  logout: '<path d="M14 4h6v16h-6M10 8l-4 4 4 4M6 12h10"/>',
  eye: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
  up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
};
export const icon = (n: keyof typeof paths) =>
  raw(`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths[n]}</svg>`);
