import { muscleName, t } from '../i18n';
import { act, data } from '../app/store';
import { uid } from '../domain/rules';
import { MUSCLES, type Exercise, type MetricKind, type Muscle } from '../domain/types';
import { confirmDialog, dialog } from '../ui/feedback';
import { $, $$, html, mount, onAct } from '../ui/html';
import { icon } from '../ui/icons';
import { addToRoutine, detailPanel } from './exercise-detail';

// Latihan yang panelnya terbuka; bertahan saat halaman digambar ulang setelah menyimpan.
let selected = '';

function editor(e?: Exercise) {
  const d = dialog(t(e ? 'Edit exercise' : 'New exercise'), html`<form class="stack">
    <label>${t('Name')}<input name="name" maxlength="60" required value="${e?.name}"></label>
    <label>${t('Muscle group')}<select name="muscle">${MUSCLES.map((m) => html`<option value="${m}" ${m === e?.muscle ? 'selected' : ''}>${muscleName(m)}</option>`)}</select></label>
    <label>${t('Tracking type')}<select name="metric" ${e ? 'disabled' : ''}><option value="reps_load">${t('Reps & load')}</option><option value="duration" ${e?.metric_kind === 'duration' ? 'selected' : ''}>${t('Duration')}</option></select></label>
    <button class="btn" type="submit">${t('Save exercise')}</button></form>`);
  const form = $<HTMLFormElement>('form', d.el);
  const id = e?.id ?? uid();
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(form);
    const ok = await act({ op: 'save_exercise', payload: {
      id, name: String(f.get('name')), muscle: f.get('muscle') as Muscle,
      metric_kind: e?.metric_kind ?? (f.get('metric') as MetricKind), expected_revision: e?.revision ?? null,
    } }, t('Exercise saved.'));
    if (ok) d.close();
  });
}

export async function library(root: HTMLElement) {
  const db = await data();
  const list = db.exercises.filter((e) => !e.archived).sort((a, b) => a.name.localeCompare(b.name));
  mount(root, html`<div class="between head"><h1 class="page-title">${t('Exercise library')}</h1><button class="btn" data-act="new">${icon('plus')} ${t('New exercise')}</button></div>
    <label class="sr" for="q">${t('Search exercises')}</label><input id="q" type="search" placeholder="${t('Search exercises')}">
    <div class="chips scroll" role="group" aria-label="${t('Filter')}">${['Semua', ...MUSCLES, 'Buatanku'].map((m, i) => html`<button data-act="chip" data-v="${m}" aria-pressed="${i === 0}">${m === 'Semua' ? t('All') : m === 'Buatanku' ? t('Mine') : muscleName(m)}</button>`)}</div>
    <div class="libsplit"><ul class="grid exlist">${list.map((e) => html`<li data-id="${e.id}" data-name="${e.name.toLowerCase()}" data-muscle="${e.muscle}" data-mine="${e.owner_id ? 1 : 0}">
      <strong><button class="cardhit" data-act="open" aria-pressed="false">${e.name}</button></strong><i class="mark" aria-hidden="true">${icon('right')}${icon('eye')}</i><span>${muscleName(e.muscle)}<em class="sel"> · ${t('Selected')}</em></span>${e.metric_kind === 'duration' && html`<span>${t('Duration')}</span>`}
      ${e.owner_id && html`<div class="row tight"><button class="btn small ghost" data-act="edit">${t('Edit')}</button><button class="btn small ghost" data-act="archive">${t('Archive')}</button></div>`}</li>`)}</ul>
    <dialog class="exdetail"></dialog></div>
    <p class="empty" id="none" hidden>${t('No matching exercise. Create your own with “New exercise”.')}</p>`);
  const split = $('.libsplit', root);
  const mark = () => {
    for (const li of $$('.exlist li', root)) {
      const on = li.dataset.id === selected;
      li.classList.toggle('on', on);
      $('.cardhit', li).setAttribute('aria-pressed', String(on));
    }
    split.classList.toggle('open', !!selected);
  };
  const panel = detailPanel($<HTMLDialogElement>('.exdetail', root), () => {
    const last = split.querySelector<HTMLElement>('li.on .cardhit');
    selected = '';
    mark();
    last?.focus();
  });
  const select = (e: (typeof list)[number]) => { selected = e.id; mark(); panel.show(e); };
  let chip = 'Semua';
  const q = $<HTMLInputElement>('#q', root);
  const filter = () => {
    let shown = 0;
    for (const li of $$('.exlist li', root)) {
      const ok = li.dataset.name!.includes(q.value.toLowerCase()) && (chip === 'Semua' || (chip === 'Buatanku' ? li.dataset.mine === '1' : li.dataset.muscle === chip));
      li.hidden = !ok;
      if (ok) shown++;
    }
    $('#none', root).hidden = shown > 0;
    // Kartu terpilih tersembunyi oleh filter: tutup panelnya.
    if (selected && split.querySelector<HTMLElement>('li.on')?.hidden) panel.shut();
  };
  q.addEventListener('input', filter);
  const of = (b: HTMLElement) => list.find((e) => e.id === b.closest('li')!.dataset.id)!;
  const current = list.find((e) => e.id === selected);
  // Elemen baru dipasang ke dokumen setelah fungsi ini selesai.
  if (current) queueMicrotask(() => select(current)); else selected = '';
  const off = onAct(root, {
    open: (b) => select(of(b)),
    shut: () => panel.shut(),
    toRoutine: () => { const e = list.find((x) => x.id === selected); if (e) void addToRoutine(e); },
    editDetail: () => editor(list.find((x) => x.id === selected)),
    new: () => editor(),
    edit: (b) => editor(of(b)),
    chip: (b) => { chip = b.dataset.v!; $$('.chips button', root).forEach((c) => c.setAttribute('aria-pressed', String(c === b))); filter(); },
    archive: async (b) => {
      const e = of(b);
      if (await confirmDialog(t('Archive {name}?', { name: e.name }), t('It can no longer be added to new routines. Its history stays.'), t('Archive')))
        await act({ op: 'archive_exercise', payload: { id: e.id, expected_revision: e.revision } }, t('Exercise archived.'));
    },
  });
  return () => {
    off();
    panel.dispose();
    if (!location.hash.startsWith('#/pustaka')) selected = '';
  };
}
