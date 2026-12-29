import { act, data } from '../app/store';
import { uid } from '../domain/rules';
import { MUSCLES, type Exercise, type MetricKind, type Muscle } from '../domain/types';
import { confirmDialog, dialog } from '../ui/feedback';
import { $, $$, html, mount, onAct } from '../ui/html';
import { icon } from '../ui/icons';

function editor(e?: Exercise) {
  const d = dialog(e ? 'Ubah latihan' : 'Latihan baru', html`<form class="stack">
    <label>Nama<input name="name" maxlength="60" required value="${e?.name}"></label>
    <label>Kelompok otot<select name="muscle">${MUSCLES.map((m) => html`<option ${m === e?.muscle ? 'selected' : ''}>${m}</option>`)}</select></label>
    <label>Cara mencatat<select name="metric" ${e ? 'disabled' : ''}><option value="reps_load">Repetisi & beban</option><option value="duration" ${e?.metric_kind === 'duration' ? 'selected' : ''}>Durasi</option></select></label>
    <button class="btn" type="submit">Simpan latihan</button></form>`);
  const form = $<HTMLFormElement>('form', d.el);
  const id = e?.id ?? uid();
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(form);
    const ok = await act({ op: 'save_exercise', payload: {
      id, name: String(f.get('name')), muscle: f.get('muscle') as Muscle,
      metric_kind: e?.metric_kind ?? (f.get('metric') as MetricKind), expected_revision: e?.revision ?? null,
    } }, 'Latihan disimpan.');
    if (ok) d.close();
  });
}

export async function library(root: HTMLElement) {
  const db = await data();
  const list = db.exercises.filter((e) => !e.archived).sort((a, b) => a.name.localeCompare(b.name));
  mount(root, html`<div class="between head"><h1 class="page-title">Pustaka latihan</h1><button class="btn" data-act="new">${icon('plus')} Latihan baru</button></div>
    <label class="sr" for="q">Cari latihan</label><input id="q" type="search" placeholder="Cari latihan">
    <div class="chips" role="group" aria-label="Saring">${['Semua', ...MUSCLES, 'Buatanku'].map((m, i) => html`<button data-act="chip" data-v="${m}" aria-pressed="${i === 0}">${m}</button>`)}</div>
    <ul class="grid">${list.map((e) => html`<li data-id="${e.id}" data-name="${e.name.toLowerCase()}" data-muscle="${e.muscle}" data-mine="${e.owner_id ? 1 : 0}">
      <strong>${e.name}</strong><span>${e.muscle}</span><span>${e.metric_kind === 'duration' ? 'Durasi' : 'Repetisi & beban'}</span>
      ${e.owner_id && html`<div class="row tight"><button class="btn small ghost" data-act="edit">Ubah</button><button class="btn small ghost" data-act="archive">Arsipkan</button></div>`}</li>`)}</ul>
    <p class="empty" id="none" hidden>Tidak ada latihan yang cocok. Buat sendiri lewat “Latihan baru”.</p>`);
  let chip = 'Semua';
  const q = $<HTMLInputElement>('#q', root);
  const filter = () => {
    let shown = 0;
    for (const li of $$('.grid li', root)) {
      const ok = li.dataset.name!.includes(q.value.toLowerCase()) && (chip === 'Semua' || (chip === 'Buatanku' ? li.dataset.mine === '1' : li.dataset.muscle === chip));
      li.hidden = !ok;
      if (ok) shown++;
    }
    $('#none', root).hidden = shown > 0;
  };
  q.addEventListener('input', filter);
  const of = (b: HTMLElement) => list.find((e) => e.id === b.closest('li')!.dataset.id)!;
  return onAct(root, {
    new: () => editor(),
    edit: (b) => editor(of(b)),
    chip: (b) => { chip = b.dataset.v!; $$('.chips button', root).forEach((c) => c.setAttribute('aria-pressed', String(c === b))); filter(); },
    archive: async (b) => {
      const e = of(b);
      if (await confirmDialog(`Arsipkan ${e.name}?`, 'Latihan ini tidak bisa dipakai di rutinitas baru. Riwayatnya tetap ada.', 'Arsipkan'))
        await act({ op: 'archive_exercise', payload: { id: e.id, expected_revision: e.revision } }, 'Latihan diarsipkan.');
    },
  });
}
