import { lang, muscleName, t } from '../i18n';
import { act, data } from '../app/store';
import { uid } from '../domain/rules';
import type { Exercise, Routine, Snapshot } from '../domain/types';
import { dialog } from '../ui/feedback';
import { $, html, mount } from '../ui/html';
import { icon } from '../ui/icons';
import { anatomy } from './anatomy';
import { ANATOMY, GROUP_REGIONS, INFO, type Region } from './exercise-info';

const STEP = { en: 0, id: 1, es: 2, ja: 3, zh: 4 } as const;
const KIND = { Compound: 'Compound', Isolation: 'Isolation', Isometric: 'Isometric', Cardio: 'Cardio' } as const;

const lookup = (e: Exercise) => {
  const info = e.owner_id ? undefined : INFO[e.name];
  return { info, primary: info?.primary ?? GROUP_REGIONS[e.muscle] ?? [], secondary: info?.secondary ?? [] };
};
const steps = (info: ReturnType<typeof lookup>['info']) => (info ? html`<ol class="howto">${info.steps.map((s) => html`<li>${s[STEP[lang()]]}</li>`)}</ol>`
  : html`<p class="muted">${t('No guide for your own exercise yet. The diagram shows its muscle group.')}</p>`);

/** Versi ringkas untuk layar latihan. */
export function formGuide(e: Exercise | undefined) {
  if (!e) return null;
  const { info, primary, secondary } = lookup(e);
  const names = (list: Region[]) => list.map((r) => ANATOMY[r]).join(', ');
  return html`<div class="formguide">${anatomy(primary, secondary, names([...primary, ...secondary]))}
    <div><p class="kind">${t('Primary target')}</p><p><strong>${names(primary)}</strong></p>${steps(info)}</div></div>`;
}

export function detail(e: Exercise) {
  const { info, primary, secondary } = lookup(e);
  const tags = (list: Region[], cls: string, label: string) => list.map((r) => html`<li class="${cls}">${ANATOMY[r]}<span class="sr"> (${label})</span></li>`);
  return html`<div class="grab" aria-hidden="true"></div>
    <header><div><p class="kind">${muscleName(e.muscle)}${info && info.kind !== 'Cardio' && ` · ${t(KIND[info.kind])}`}</p><h2>${e.name}</h2></div>
      <button class="iconbtn" data-act="shut" aria-label="${t('Close')}">${icon('x')}</button></header>
    ${anatomy(primary, secondary, [...primary, ...secondary].map((r) => ANATOMY[r]).join(', '))}
    <h3>${t('Muscles worked')}</h3>
    <ul class="worked">${tags(primary, 'p', t('Primary target'))}${tags(secondary, 's', t('Secondary'))}</ul>
    <h3>${t('How to perform')}</h3>
    ${steps(info)}
    <div class="exactions"><button class="btn" data-act="toRoutine">${t('Add to routine')}</button>
      ${e.owner_id && html`<button class="btn ghost" data-act="editDetail">${t('Edit')}</button>`}</div>`;
}

/** Tambahkan latihan ke rutinitas yang dipilih, atau buat rutinitas baru. */
export async function addToRoutine(e: Exercise) {
  const db: Snapshot = await data();
  const routines = db.routines.filter((r) => !r.archived).sort((a, b) => a.title.localeCompare(b.title));
  const d = dialog(t('Add to routine'), html`
    ${routines.length > 0 && html`<ul class="list pick">${routines.map((r) => html`<li><button data-id="${r.id}"><strong>${r.title}</strong><span>${t('Exercises: {a}, sets: {b}', { a: r.items.length, b: r.items.reduce((x, i) => x + i.planned_sets, 0) })}</span></button></li>`)}</ul>`}
    <form class="stack"><label>${t('New routine')}<input name="title" maxlength="60" required placeholder="Push Day"></label><button class="btn ghost" type="submit">${t('Create routine')}</button></form>`);
  let busy = false;
  const save = async (r: Pick<Routine, 'id' | 'title' | 'items'>) => {
    if (busy) return;
    busy = true;
    const item = { id: uid(), exercise_id: e.id, planned_sets: 3, rest_seconds: db.preferences.default_rest_seconds, origin: e.owner_id ? 'custom' as const : 'global' as const };
    const ok = await act({ op: 'save_routine', payload: { id: r.id, title: r.title, items: [...r.items, item] } }, t('{name} added to {routine}.', { name: e.name, routine: r.title }));
    if (ok) d.close();
    busy = false;
  };
  d.el.querySelector('.pick')?.addEventListener('click', (ev) => {
    const r = routines.find((x) => x.id === (ev.target as Element).closest<HTMLElement>('button')?.dataset.id);
    if (r) void save(r);
  });
  const form = $<HTMLFormElement>('form', d.el);
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    void save({ id: uid(), title: String(new FormData(form).get('title')), items: [] });
  });
}

/** Panel samping di tablet/desktop, bottom sheet di HP. */
export function detailPanel(el: HTMLDialogElement, onUserClose: () => void) {
  const phone = matchMedia('(max-width: 767px)');
  let shown: Exercise | undefined;
  const open = () => {
    if (!el.isConnected) return;
    if (el.open) el.close();
    if (!shown) return;
    mount(el, html`${detail(shown)}`);
    el.setAttribute('aria-label', shown.name);
    el.classList.toggle('sheet', phone.matches);
    if (phone.matches) el.showModal(); else el.show();
    el.scrollTop = 0;
    drag();
  };
  const shut = () => { shown = undefined; if (el.open) el.close(); onUserClose(); };
  // Usap pegangan ke bawah untuk menutup sheet.
  const drag = () => {
    const grab = $('.grab', el);
    let y = 0;
    grab.addEventListener('pointerdown', (e) => { y = e.clientY; grab.setPointerCapture(e.pointerId); });
    grab.addEventListener('pointerup', (e) => { if (e.clientY - y > 50) shut(); });
  };
  el.addEventListener('cancel', (e) => { e.preventDefault(); shut(); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); shut(); } });
  // Ketuk area gelap di luar sheet.
  el.addEventListener('click', (e) => { if (e.target === el && el.classList.contains('sheet') && e.clientY < el.getBoundingClientRect().top) shut(); });
  phone.addEventListener('change', open);
  return {
    show: (e: Exercise) => { shown = e; open(); },
    shut,
    dispose: () => phone.removeEventListener('change', open),
  };
}
