import { act, applyTheme, data, resetStore } from '../app/store';
import { backend } from '../data';
import { clearDraft } from '../data/draft';
import { fromKg } from '../domain/rules';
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
  const rows: unknown[][] = [['session_id', 'sesi', 'status', 'mulai', 'selesai', 'latihan', 'set', 'repetisi', 'beban_kg', 'durasi_detik', 'jarak_m']];
  for (const s of db.sessions) for (const x of s.sets)
    rows.push([s.id, s.title, s.status, s.started_at, s.ended_at, x.exercise_name, x.position + 1, x.reps, x.load_kg, x.duration_s, x.distance_m]);
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

function deliver(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const d = dialog(`Ekspor ${name}`, html`<div class="stack">${import.meta.env.MODE !== 'single' && html`<a class="btn" href="${url}" download="${name}">Unduh berkas</a>`}
    <p class="muted">Unduh berkasnya, atau salin isinya.</p><textarea readonly rows="8">${text}</textarea><button class="btn ghost" data-copy>Salin isi</button></div>`);
  $('[data-copy]', d.el).addEventListener('click', () => navigator.clipboard.writeText(text).then(() => toast('Disalin.'), () => toast('Tidak bisa menyalin otomatis. Pilih teksnya lalu salin.', 'error')));
  d.el.addEventListener('close', () => URL.revokeObjectURL(url));
}

/** Halaman "Profil saya": identitas akun. */
export async function profile(root: HTMLElement) {
  const db = await data();
  const p = db.profile;
  const user = await backend.currentUser();
  const zones: string[] = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
  if (!zones.includes(p.timezone)) zones.push(p.timezone);

  mount(root, html`<h1 class="page-title">Profil saya</h1>
    <div class="settings">
      <section><h2>Data diri</h2><p class="muted">${backend.mode === 'demo' ? 'Akun demo di browser ini' : user?.email}</p>
        <form class="stack"><label>Nama tampilan<input name="display_name" maxlength="60" value="${p.display_name}" required></label>
        <label>Zona waktu<select name="timezone">${zones.map((z) => html`<option ${z === p.timezone ? 'selected' : ''}>${z}</option>`)}</select></label>
        <button class="btn" type="submit">Simpan profil</button></form>
        <p>Target mingguan: <strong>${db.preferences.weekly_target_count} sesi</strong></p></section>
    </div>`);
  const form = $<HTMLFormElement>('form', root);
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = new FormData(form);
    void act({ op: 'update_profile', payload: { display_name: String(f.get('display_name')), timezone: String(f.get('timezone')) } }, 'Profil disimpan.');
  });
  return () => undefined;
}

export async function settings(root: HTMLElement) {
  const db = await data();
  const p = db.profile;
  const choice = (name: keyof Profile, label: string, options: [string, string][]) => html`<fieldset><legend>${label}</legend><div class="chips">
    ${options.map(([v, l]) => html`<button data-act="set" data-k="${name}" data-v="${v}" aria-pressed="${p[name] === v}">${l}</button>`)}</div></fieldset>`;

  mount(root, html`<h1 class="page-title">Pengaturan</h1>
    <div class="settings">
      <section><h2>Tampilan & satuan</h2>
        ${choice('theme', 'Tema', [['light', 'Terang'], ['dark', 'Gelap'], ['system', 'Sistem']])}
        ${choice('weight_unit', 'Satuan beban', [['kg', 'kg'], ['lb', 'lb']])}
        ${choice('distance_unit', 'Satuan jarak', [['km', 'km'], ['mile', 'mile']])}</section>
      <section><h2>Data kamu</h2><p class="muted">Seluruh data latihan milikmu. Beban di ekspor selalu dalam kg (${fromKg(1, 'lb')} lb per kg).</p>
        <div class="row"><button class="btn ghost" data-act="json">Ekspor JSON</button><button class="btn ghost" data-act="csv">Ekspor CSV</button></div></section>
      <section><h2>Hapus akun</h2><p class="muted">Menghapus semua data latihanmu secara permanen.</p><div class="row"><button class="btn danger" data-act="delete">Hapus akun</button></div></section>
    </div>`);
  return onAct(root, {
    set: (b) => void act({ op: 'update_profile', payload: { [b.dataset.k!]: b.dataset.v } }, 'Pengaturan disimpan.').then((ok) => { if (ok && b.dataset.k === 'theme') applyTheme(b.dataset.v as Profile['theme']); }),
    json: () => deliver('forma-data.json', 'application/json', JSON.stringify(db, null, 2)),
    csv: () => deliver('forma-set.csv', 'text/csv', toCsv(db)),
    delete: async () => {
      if (!(await confirmDialog('Hapus akun permanen?', 'Semua latihan, rutinitas, dan jadwalmu dihapus dan tidak bisa dikembalikan. Ekspor dulu bila perlu.', 'Hapus akun saya'))) return;
      try {
        await backend.deleteAccount();
        await clearDraft(p.user_id).catch(() => undefined);
        resetStore();
        toast('Akun dihapus.');
        go('#/');
      } catch (e) { toast(errorText(e), 'error'); }
    },
  });
}
