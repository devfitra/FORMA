import { act } from '../app/store';
import { dayLabel } from '../app/format';
import { t } from '../i18n';
import { dateKey, draftSetError, fromKg, fromMeters, num, toKg, toMeters } from '../domain/rules';
import type { Profile, Session } from '../domain/types';
import { confirmDialog, dialog, toast } from '../ui/feedback';
import { $, $$, html } from '../ui/html';

export async function deleteSession(s: Session) {
  if (await confirmDialog(t('Delete this session?'), t('It is removed from your history, records, and charts. This cannot be undone.'), t('Delete')))
    await act({ op: 'delete_session', payload: { id: s.id } }, t('Session deleted.'));
}

/** Koreksi angka set yang sudah tersimpan, atau buang set yang salah. */
export function editSession(s: Session, p: Profile) {
  const wu = p.weight_unit, du = p.distance_unit;
  const shown = s.sets.map((x) => ({
    reps: String(x.reps ?? ''), load: x.load_kg === null ? '' : String(fromKg(x.load_kg, wu)),
    duration: String(x.duration_s ?? ''), distance: x.distance_m ? String(fromMeters(x.distance_m, du)) : '',
  }));
  const field = (i: number, key: 'reps' | 'load' | 'duration' | 'distance', label: string) =>
    html`<label>${label}<input inputmode="decimal" data-f="${key}" value="${shown[i]![key]}"></label>`;
  const d = dialog(t('Edit session'), html`<p class="muted">${s.title}, ${dayLabel(dateKey(new Date(s.started_at), p.timezone))}</p>
    <form class="stack" novalidate>
      <ol class="editsets">${s.sets.map((x, i) => html`<li data-i="${i}">
        <div class="between"><strong>${x.exercise_name}</strong><button type="button" class="link danger" data-drop>${t('Remove set')}</button></div>
        <div class="row">${x.metric_kind === 'duration'
          ? [field(i, 'duration', t('Seconds')), field(i, 'distance', t('Distance ({unit})', { unit: du }))]
          : [field(i, 'load', t('Load ({unit})', { unit: wu })), field(i, 'reps', t('Reps'))]}</div></li>`)}</ol>
      <button class="btn" type="submit">${t('Save changes')}</button></form>`);
  const form = $<HTMLFormElement>('form', d.el);
  form.addEventListener('click', (e) => (e.target as Element).closest('[data-drop]')?.closest('li')!.remove());
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const sets = [];
    for (const li of $$<HTMLLIElement>('li', form)) {
      const i = Number(li.dataset.i), x = s.sets[i]!, was = shown[i]!;
      const now = { ...was };
      for (const input of $$<HTMLInputElement>('input', li)) now[input.dataset.f as keyof typeof now] = input.value;
      const error = draftSetError(x.metric_kind, now);
      if (error) { toast(`${x.exercise_name}: ${error}`, 'error'); return; }
      const timed = x.metric_kind === 'duration';
      // Angka yang tidak disentuh memakai nilai asli, supaya konversi satuan tidak menggesernya.
      sets.push({
        id: x.id,
        reps: timed ? null : Math.floor(num(now.reps)),
        load_kg: timed ? null : now.load === was.load ? x.load_kg : toKg(num(now.load), wu),
        duration_s: timed ? Math.floor(num(now.duration)) : null,
        distance_m: !timed ? null : now.distance === was.distance ? x.distance_m : num(now.distance) > 0 ? toMeters(num(now.distance), du) : null,
      });
    }
    if (!sets.length) { toast(t('Keep at least one set, or delete the session.'), 'error'); return; }
    if (await act({ op: 'edit_session', payload: { id: s.id, sets } }, t('Session updated.'))) d.close();
  });
}
