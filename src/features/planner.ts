import { muscleName, t } from '../i18n';
import { act, data } from '../app/store';
import { uid } from '../domain/rules';
import type { Exercise, Routine } from '../domain/types';
import { confirmDialog, dialog, toast } from '../ui/feedback';
import { $, $$, html, mount, onAct } from '../ui/html';
import { icon } from '../ui/icons';
import { go } from '../ui/router';
import { beginWorkout } from './workout';

/** Pemilih latihan dengan pencarian; dipakai planner dan layar latihan. */
export function pickExercise(all: Exercise[], onPick: (e: Exercise) => void) {
  const list = all.filter((e) => !e.archived).sort((a, b) => a.name.localeCompare(b.name));
  const d = dialog(t('Add exercise'), html`<label class="sr" for="q">${t('Search exercises')}</label><input id="q" type="search" placeholder="${t('Search by name or muscle')}">
    <ul class="list pick">${list.map((e) => html`<li data-q="${(e.name + ' ' + muscleName(e.muscle)).toLowerCase()}"><button data-id="${e.id}"><strong>${e.name}</strong><span>${muscleName(e.muscle)}, ${t(e.metric_kind === 'duration' ? 'duration' : 'reps & load')}</span></button></li>`)}</ul>`);
  const q = $<HTMLInputElement>('#q', d.el);
  q.addEventListener('input', () => $$('.pick li', d.el).forEach((li) => { li.hidden = !li.dataset.q!.includes(q.value.toLowerCase()); }));
  $('.pick', d.el).addEventListener('click', (ev) => {
    const id = (ev.target as Element).closest<HTMLElement>('button')?.dataset.id;
    const found = list.find((e) => e.id === id);
    if (found) { d.close(); onPick(found); }
  });
}

export async function planner(root: HTMLElement, id?: string) {
  const db = await data();
  const routines = db.routines.filter((r) => !r.archived).sort((a, b) => a.title.localeCompare(b.title));
  // Di layar lebar, rutinitas pertama langsung terbuka agar panel kanan tidak kosong.
  const saved = routines.find((r) => r.id === (id ?? (matchMedia('(min-width: 1024px)').matches ? routines[0]?.id : undefined)));
  const isNew = id === 'baru';
  const form: Routine | null = saved ? structuredClone(saved)
    : isNew ? { id: uid(), owner_id: db.profile.user_id, title: '', archived: false, items: [] } : null;
  let dirty = false;

  mount(root, html`<div class="between head"><h1 class="page-title">${t('Routines')}</h1><a class="btn" href="#/rutinitas/baru">${icon('plus')} ${t('New routine')}</a></div>
    <div class="planner ${form ? 'editing' : ''}">
      <aside>${routines.length ? html`<ul class="list routines">${routines.map((r) => html`<li class="${r.id === saved?.id ? 'on' : ''}"><a href="#/rutinitas/${r.id}" ${r.id === saved?.id ? 'aria-current="true"' : ''}><strong>${r.title}</strong><span>${t('Exercises: {a}, sets: {b}', { a: r.items.length, b: r.items.reduce((x, i) => x + i.planned_sets, 0) })}</span></a></li>`)}</ul>`
        : html`<p class="empty">${t('No routines yet. Create your first, for example “Push Day”.')}</p>`}</aside>
      <section class="editor"></section>
    </div>`);
  const editor = $('.editor', root);

  const draw = () => {
    if (!form) { mount(editor, html`<p class="empty">${t('Pick a routine from the list to view or edit it.')}</p>`); return; }
    mount(editor, html`<a class="back" href="#/rutinitas">${icon('left')} ${t('All routines')}</a>
      <label>${t('Routine name')}<input id="title" maxlength="60" value="${form.title}" placeholder="Push Day"></label>
      <ol class="items">${form.items.map((it, i) => {
        const e = db.exercises.find((x) => x.id === it.exercise_id);
        return html`<li data-i="${i}"><div class="between"><strong>${e?.name ?? t('Exercise')}${e?.archived && ` ${t('(archived)')}`}</strong>
          <span class="row tight"><button class="iconbtn" data-act="up" aria-label="${t('Move up')}" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button>
          <button class="iconbtn" data-act="down" aria-label="${t('Move down')}" ${i === form.items.length - 1 ? 'disabled' : ''}>${icon('down')}</button>
          <button class="iconbtn" data-act="remove" aria-label="${t('Remove')}">${icon('x')}</button></span></div>
          <div class="row"><label>${t('Sets')}<input type="number" data-f="planned_sets" min="1" max="20" value="${it.planned_sets}"></label>
          <label>${t('Rest (seconds)')}<input type="number" data-f="rest_seconds" min="0" max="900" step="15" value="${it.rest_seconds}"></label></div></li>`;
      })}</ol>
      <button class="btn ghost wide" data-act="add">${icon('plus')} ${t('Add exercise')}</button>
      <div class="row end actions">
        ${saved && html`<button class="btn ghost" data-act="archive">${t('Archive')}</button><button class="btn ghost" data-act="start">${icon('play')} ${t('Start workout')}</button>`}
        <button class="btn" data-act="save">${t('Save routine')}</button></div>`);
  };
  draw();
  editor.addEventListener('input', (ev) => {
    const el = ev.target as HTMLInputElement;
    if (!form) return;
    dirty = true;
    if (el.id === 'title') form.title = el.value;
    else if (el.dataset.f) form.items[Number(el.closest('li')!.dataset.i)]![el.dataset.f as 'planned_sets'] = Number(el.value);
  });
  const move = (b: HTMLElement, by: number) => {
    const i = Number(b.closest('li')!.dataset.i);
    const [x] = form!.items.splice(i, 1);
    form!.items.splice(i + by, 0, x!);
    dirty = true;
    draw();
  };
  return onAct(root, {
    up: (b) => move(b, -1),
    down: (b) => move(b, 1),
    remove: (b) => { form!.items.splice(Number(b.closest('li')!.dataset.i), 1); dirty = true; draw(); },
    add: () => pickExercise(db.exercises, (e) => {
      form!.items.push({ id: uid(), exercise_id: e.id, planned_sets: 3, rest_seconds: db.preferences.default_rest_seconds, origin: e.owner_id ? 'custom' : 'global' });
      dirty = true;
      draw();
    }),
    save: (b) => {
      (b as HTMLButtonElement).disabled = true;
      void act({ op: 'save_routine', payload: { id: form!.id, title: form!.title, items: form!.items } }, t('Routine saved.'), `#/rutinitas/${form!.id}`)
        .then(() => { (b as HTMLButtonElement).disabled = false; });
    },
    archive: async () => {
      if (await confirmDialog(t('Archive this routine?'), t('Upcoming schedules are cancelled. Your workout history stays.'), t('Archive'))) {
        await act({ op: 'archive_routine', payload: { id: form!.id } }, t('Routine archived.'), '#/rutinitas');
        go('#/rutinitas');
      }
    },
    start: () => {
      if (dirty) toast(t('Save your changes before starting.'), 'error');
      else void beginWorkout(db, { routineId: form!.id });
    },
  });
}
