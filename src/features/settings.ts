import { LANGS, lang, t } from '../i18n';
import { languageButton } from './language';
import { act, applyTheme, data, resetStore } from '../app/store';
import { backend } from '../data';
import { clearDraft } from '../data/draft';
import type { Profile, Snapshot } from '../domain/types';
import { confirmDialog, dialog, errorText, toast } from '../ui/feedback';
import { $, html, mount, onAct } from '../ui/html';
import { go } from '../ui/router';

/** Lindungi dari formula injection saat CSV dibuka di spreadsheet. */
const cell = (v: unknown) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
};
export function toCsv(db: Snapshot): string {
  const rows: unknown[][] = [['session_id', 'session', 'status', 'started_at', 'ended_at', 'exercise', 'set', 'reps', 'load_kg', 'duration_s', 'distance_m']];
  for (const s of db.sessions) for (const x of s.sets)
    rows.push([s.id, s.title, s.status, s.started_at, s.ended_at, x.exercise_name, x.position + 1, x.reps, x.load_kg, x.duration_s, x.distance_m]);
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

function deliver(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const d = dialog(t('Export {name}', { name }), html`<div class="stack">${import.meta.env.MODE !== 'single' && html`<a class="btn" href="${url}" download="${name}">${t('Download file')}</a>`}
    <p class="muted">${t('Download the file, or copy its contents.')}</p><textarea readonly rows="8">${text}</textarea><button class="btn ghost" data-copy>${t('Copy contents')}</button></div>`);
  $('[data-copy]', d.el).addEventListener('click', () => navigator.clipboard.writeText(text).then(() => toast(t('Copied.')), () => toast(t('Could not copy automatically. Select the text and copy it.'), 'error')));
  d.el.addEventListener('close', () => URL.revokeObjectURL(url));
}

/** Halaman "Profil saya": identitas akun. */
export async function profile(root: HTMLElement) {
  const db = await data();
  const p = db.profile;
  const user = await backend.currentUser();
  const zones: string[] = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
  if (!zones.includes(p.timezone)) zones.push(p.timezone);

  mount(root, html`<h1 class="page-title">${t('My profile')}</h1>
    <div class="settings">
      <section><h2>${t('Your details')}</h2><p class="muted">${backend.mode === 'demo' ? t('Demo account in this browser') : user?.email}</p>
        <form class="stack"><label>${t('Display name')}<input name="display_name" maxlength="60" value="${p.display_name}" required></label>
        <label>${t('Time zone')}<select name="timezone">${zones.map((z) => html`<option ${z === p.timezone ? 'selected' : ''}>${z}</option>`)}</select></label>
        <button class="btn" type="submit">${t('Save profile')}</button></form>
        <p>${t('Weekly target')}: <strong>${t('Sessions per week: {n}', { n: db.preferences.weekly_target_count })}</strong></p></section>
    </div>`);
  const form = $<HTMLFormElement>('form', root);
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = new FormData(form);
    void act({ op: 'update_profile', payload: { display_name: String(f.get('display_name')), timezone: String(f.get('timezone')) } }, t('Profile saved.'));
  });
  return () => undefined;
}

export async function settings(root: HTMLElement) {
  const db = await data();
  const p = db.profile;
  const choice = (name: keyof Profile, label: string, options: [string, string][]) => html`<fieldset><legend>${label}</legend><div class="chips">
    ${options.map(([v, l]) => html`<button data-act="set" data-k="${name}" data-v="${v}" aria-pressed="${p[name] === v}">${l}</button>`)}</div></fieldset>`;

  mount(root, html`<h1 class="page-title">${t('Settings')}</h1>
    <div class="settings">
      <section><h2>${t('Language')}</h2><div class="row">${languageButton()}<span class="muted">${LANGS.find((l) => l.code === lang())!.name}</span></div></section>
      <section><h2>${t('Display & units')}</h2>
        ${choice('theme', t('Theme'), [['light', t('Light')], ['dark', t('Dark')], ['system', t('System')]])}
        ${choice('weight_unit', t('Load unit'), [['kg', 'kg'], ['lb', 'lb']])}
        ${choice('distance_unit', t('Distance unit'), [['km', 'km'], ['mile', 'mile']])}</section>
      <section><h2>${t('Your data')}</h2><p class="muted">${t('All your training data. Exported loads are always in kg.')}</p>
        <div class="row"><button class="btn ghost" data-act="json">${t('Export JSON')}</button><button class="btn ghost" data-act="csv">${t('Export CSV')}</button></div></section>
      <section><h2>${t('Delete account')}</h2><p class="muted">${t('Permanently deletes all your training data.')}</p><div class="row"><button class="btn danger" data-act="delete">${t('Delete account')}</button></div></section>
    </div>`);
  return onAct(root, {
    set: (b) => void act({ op: 'update_profile', payload: { [b.dataset.k!]: b.dataset.v } }, t('Settings saved.')).then((ok) => { if (ok && b.dataset.k === 'theme') applyTheme(b.dataset.v as Profile['theme']); }),
    json: () => deliver('forma-data.json', 'application/json', JSON.stringify(db, null, 2)),
    csv: () => deliver('forma-set.csv', 'text/csv', toCsv(db)),
    delete: async () => {
      if (!(await confirmDialog(t('Delete account permanently?'), t('All workouts, routines, and schedules are deleted and cannot be restored. Export first if you need them.'), t('Delete my account')))) return;
      try {
        await backend.deleteAccount();
        await clearDraft(p.user_id).catch(() => undefined);
        resetStore();
        toast(t('Account deleted.'));
        go('#/');
      } catch (e) { toast(errorText(e), 'error'); }
    },
  });
}
