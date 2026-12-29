import { clock, n } from '../app/format';
import { data, resetStore } from '../app/store';
import { backend } from '../data';
import { UncertainError } from '../data/backend';
import { clearDraft, loadDraft, saveDraft } from '../data/draft';
import { DomainError } from '../domain/reducer';
import { completedSessions, draftRecords, draftSetError, draftToSets, fromKg, num, uid } from '../domain/rules';
import type { Draft, DraftEntry, DraftSet, Exercise, Snapshot } from '../domain/types';
import { celebrate } from '../ui/celebrate';
import { confirmDialog, errorText, toast } from '../ui/feedback';
import { $, $$, html, mount, onAct } from '../ui/html';
import { icon } from '../ui/icons';
import { go } from '../ui/router';
import { pickExercise } from './planner';

const blank = (): DraftSet => ({ id: uid(), reps: '', load: '', duration: '', distance: '', done: false });

/** Isi awal diambil dari sesi terakhir latihan yang sama. */
function entry(db: Snapshot, e: Exercise, sets: number, rest: number): DraftEntry {
  const last = completedSessions(db.sessions).sort((a, b) => b.started_at.localeCompare(a.started_at))
    .find((s) => s.sets.some((x) => x.exercise_id === e.id))?.sets.filter((x) => x.exercise_id === e.id) ?? [];
  return {
    key: uid(), exercise_id: e.id, name: e.name, muscle: e.muscle, metric_kind: e.metric_kind, rest_seconds: rest,
    sets: Array.from({ length: sets }, (_, i) => {
      const p = last[i] ?? last[last.length - 1];
      return { ...blank(), reps: p?.reps ? String(p.reps) : '', load: p?.load_kg != null ? String(fromKg(p.load_kg, db.profile.weight_unit)) : '', duration: p?.duration_s ? String(p.duration_s) : '' };
    }),
  };
}

export async function beginWorkout(db: Snapshot, from: { routineId?: string; scheduleId?: string }) {
  try {
    if (await loadDraft(db.profile.user_id)) {
      toast('Selesaikan atau buang latihan yang sedang berjalan dulu.');
      go('#/latihan');
      return;
    }
    const sch = db.schedules.find((s) => s.id === from.scheduleId);
    const routine = db.routines.find((r) => r.id === (sch?.routine_id ?? from.routineId));
    const draft: Draft = {
      session_id: uid(), owner_id: db.profile.user_id, schedule_id: sch?.id ?? null, title: routine?.title ?? 'Latihan bebas',
      started_at: new Date().toISOString(), pending: null,
      entries: (routine?.items ?? []).flatMap((it) => {
        const e = db.exercises.find((x) => x.id === it.exercise_id);
        return e ? [entry(db, e, it.planned_sets, it.rest_seconds)] : [];
      }),
    };
    await saveDraft(draft);
    go('#/latihan');
  } catch (e) {
    toast(`Latihan belum bisa dimulai: ${errorText(e)}`, 'error');
  }
}

export async function workout(root: HTMLElement) {
  const db = await data();
  const me = db.profile.user_id;
  let draft: Draft | undefined;
  try { draft = await loadDraft(me); } catch {
    mount(root, html`<main class="focus"><h1>Draf tidak bisa dibaca</h1><p>Penyimpanan browser menolak akses. Muat ulang halaman; datanya tidak kami timpa.</p><a class="btn" href="#/dashboard">Kembali ke dashboard</a></main>`);
    return () => undefined;
  }
  if (!draft) {
    mount(root, html`<main class="focus"><h1>Tidak ada latihan berjalan</h1><p>Mulai dari dashboard, rutinitas, atau kalender.</p><a class="btn" href="#/dashboard">Kembali ke dashboard</a></main>`);
    return () => undefined;
  }
  const d = draft;
  const wu = db.profile.weight_unit, du = db.profile.distance_unit;
  let restEnd = 0, restTotal = 0, busy = false;

  const status = (ok: boolean) => {
    const el = root.querySelector('.save-status');
    if (!el) return;
    el.textContent = ok ? 'Draf tersimpan di perangkat' : 'Draf GAGAL disimpan. Jangan tutup halaman ini.';
    el.classList.toggle('bad', !ok);
  };
  const persist = () => saveDraft(d).then(() => status(true), () => status(false));

  const draw = () => {
    const total = d.entries.reduce((a, e) => a + e.sets.length, 0);
    const done = d.entries.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
    const lock = d.pending ? 'disabled' : '';
    const records = draftRecords(d, db.sessions, wu);
    mount(root, html`<main class="focus">
      <header class="focusbar">
        <a class="back" href="#/dashboard">${icon('left')} Dashboard</a>
        <span class="timer" aria-label="Durasi latihan">00:00</span>
        <button class="btn" data-act="finish">${d.pending ? 'Coba simpan lagi' : 'Selesai'}</button>
        <div class="progress" role="progressbar" aria-label="Set selesai" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${total ? (done / total) * 100 : 0}%"></i></div>
      </header>
      <h1>${d.title}</h1>
      <p class="save-status" role="status">Draf tersimpan di perangkat</p>
      ${d.pending && html`<div class="warn" role="alert"><p><strong>Belum dikonfirmasi tersimpan.</strong> Hasilmu aman di perangkat ini dan dikunci sampai server menjawab.</p><button class="btn small ghost" data-act="unlock">Ubah lagi</button></div>`}
      ${d.entries.map((e, ei) => {
        const timed = e.metric_kind === 'duration';
        return html`<section class="entry" data-e="${ei}">
          <div class="between"><h2>${e.name}</h2><button class="iconbtn" data-act="removeEntry" aria-label="Hapus ${e.name}" ${lock}>${icon('x')}</button></div>
          <div class="sethead"><span>Set</span><span>${timed ? 'Detik' : `Beban (${wu})`}</span><span>${timed ? `Jarak (${du})` : 'Repetisi'}</span><span></span></div>
          ${e.sets.map((s, si) => html`<div class="setrow ${s.done ? 'done' : ''} ${records.has(s.id) ? 'is-pr' : ''}" data-s="${si}">
            <span>${records.has(s.id) ? html`<b class="prmark">Rekor</b>` : si + 1}</span>
            <input inputmode="decimal" data-f="${timed ? 'duration' : 'load'}" value="${timed ? s.duration : s.load}" aria-label="${timed ? 'Durasi detik' : 'Beban'} set ${si + 1} ${e.name}" ${s.done || d.pending ? 'readonly' : ''}>
            <input inputmode="decimal" data-f="${timed ? 'distance' : 'reps'}" value="${timed ? s.distance : s.reps}" aria-label="${timed ? 'Jarak' : 'Repetisi'} set ${si + 1} ${e.name}" ${s.done || d.pending ? 'readonly' : ''}>
            <button class="check" data-act="toggle" aria-pressed="${s.done}" aria-label="Selesaikan set ${si + 1} ${e.name}" ${lock}>${icon('check')}</button>
          </div>`)}
          <div class="row tight"><button class="btn small ghost" data-act="addSet" ${lock}>Tambah set</button>
          ${e.sets.length > 1 && html`<button class="btn small ghost" data-act="removeSet" ${lock}>Hapus set terakhir</button>`}</div>
        </section>`;
      })}
      ${!d.entries.length && html`<p class="empty">Tambahkan latihan pertama untuk mulai mencatat.</p>`}
      <button class="btn ghost wide" data-act="add" ${lock}>${icon('plus')} Tambah latihan</button>
      <button class="link danger" data-act="abandon" ${lock}>Akhiri tanpa menyelesaikan</button>
      <div class="rest" hidden><div class="fill"></div><span>Istirahat <strong></strong></span><span class="row tight"><button data-act="more">+15 dtk</button><button data-act="skip">Lewati</button></span><span class="sr" aria-live="assertive"></span></div>
    </main>`);
    tick();
  };

  function tick() {
    const t = root.querySelector('.timer');
    if (t) t.textContent = clock((Date.now() - +new Date(d.started_at)) / 1000);
    const box = root.querySelector<HTMLElement>('.rest');
    if (!box) return;
    const left = Math.ceil((restEnd - Date.now()) / 1000);
    if (restEnd && left <= 0) { restEnd = 0; $('[aria-live]', box).textContent = 'Istirahat selesai.'; toast('Istirahat selesai. Lanjut set berikutnya.'); navigator.vibrate?.(200); }
    box.hidden = !restEnd;
    if (restEnd) { $('strong', box).textContent = clock(left); $('.fill', box).style.width = `${Math.min(100, (left / restTotal) * 100)}%`; }
  }

  async function save(kind: 'completed' | 'abandoned') {
    if (busy) return;
    busy = true;
    try {
      // Kunci mutation_id di draf sebelum mengirim, agar pengiriman ulang tidak menduplikasi.
      d.pending ??= { mutation_id: uid(), op: 'save_session', payload: {
        id: d.session_id, schedule_id: d.schedule_id, title: d.title, status: kind,
        started_at: d.started_at, ended_at: new Date().toISOString(), sets: draftToSets(d, wu, du),
      } };
      await saveDraft(d);
      await backend.mutate(d.pending);
      await done(d.pending.op === 'save_session' && d.pending.payload.status === 'completed');
    } catch (e) {
      if (e instanceof DomainError && e.code === 'already_saved') await done(true);
      else {
        if (!(e instanceof UncertainError)) d.pending = null; // ditolak pasti: boleh diperbaiki
        await persist();
        draw();
        toast(errorText(e), 'error');
      }
    } finally { busy = false; }
  }
  async function done(completed: boolean) {
    const sets = d.pending?.op === 'save_session' ? d.pending.payload.sets : [];
    const records = completed ? draftRecords(d, db.sessions, wu).size : 0;
    await clearDraft(me).catch(() => toast('Tersimpan, tetapi draf lokal belum terhapus.', 'error'));
    resetStore();
    if (completed) celebrate();
    toast(completed ? `Sesi tersimpan: ${sets.length} set, ${n(fromKg(sets.reduce((a, s) => a + (s.reps ?? 0) * (s.load_kg ?? 0), 0), wu))} ${wu}.${records ? ` ${records} rekor baru!` : ''}` : 'Sesi diakhiri.');
    go('#/dashboard');
  }

  draw();
  const timer = setInterval(tick, 500);
  const input = (ev: Event) => {
    const el = ev.target as HTMLInputElement;
    if (!el.dataset.f || d.pending) return;
    const s = d.entries[Number(el.closest<HTMLElement>('.entry')!.dataset.e)]!.sets[Number(el.closest<HTMLElement>('.setrow')!.dataset.s)]!;
    s[el.dataset.f as 'reps'] = el.value;
    void persist();
  };
  root.addEventListener('input', input);
  const at = (b: HTMLElement) => Number(b.closest<HTMLElement>('.entry')!.dataset.e);
  const redraw = () => { draw(); void persist(); };

  const off = onAct(root, {
    toggle: (b) => {
      const e = d.entries[at(b)]!, rowEl = b.closest<HTMLElement>('.setrow')!, s = e.sets[Number(rowEl.dataset.s)]!;
      if (!s.done) {
        const err = draftSetError(e.metric_kind, s);
        if (err) { toast(err, 'error'); $$<HTMLInputElement>('input', rowEl).find((i) => !num(i.value))?.focus(); return; }
        s.done = true;
        if (e.rest_seconds) { restTotal = e.rest_seconds; restEnd = Date.now() + restTotal * 1000; }
      } else { s.done = false; restEnd = 0; }
      redraw();
      const record = s.done && draftRecords(d, db.sessions, wu).get(s.id);
      if (record) toast(`Rekor baru ${e.name}: ${record === 'load' ? `${n(num(s.load))} ${wu}` : record === 'reps' ? `${n(num(s.reps))} repetisi` : clock(num(s.duration))}!`);
      if (s.done) root.querySelector(`.entry[data-e="${d.entries.indexOf(e)}"] .setrow[data-s="${e.sets.indexOf(s)}"]`)?.classList.add('just-done');
    },
    addSet: (b) => { const e = d.entries[at(b)]!; e.sets.push({ ...(e.sets[e.sets.length - 1] ?? blank()), id: uid(), done: false }); redraw(); },
    removeSet: (b) => { d.entries[at(b)]!.sets.pop(); redraw(); },
    removeEntry: async (b) => {
      const i = at(b);
      if (await confirmDialog(`Hapus ${d.entries[i]!.name}?`, 'Set yang sudah dicatat untuk latihan ini ikut terhapus.', 'Hapus')) { d.entries.splice(i, 1); redraw(); }
    },
    add: () => pickExercise(db.exercises, (e) => { d.entries.push(entry(db, e, 3, db.preferences.default_rest_seconds)); redraw(); }),
    more: () => { restEnd += 15000; restTotal += 15; tick(); },
    skip: () => { restEnd = 0; tick(); },
    unlock: () => { d.pending = null; redraw(); },
    finish: async () => {
      if (d.pending) return void save('completed');
      const n_ = d.entries.flatMap((e) => e.sets);
      const checked = n_.filter((s) => s.done).length;
      if (!checked) return toast('Centang minimal satu set sebelum menyelesaikan.', 'error');
      if (checked < n_.length && !(await confirmDialog('Selesaikan latihan?', `${n_.length - checked} set belum dicentang dan tidak akan disimpan.`, 'Selesaikan'))) return;
      await save('completed');
    },
    abandon: async () => {
      if (await confirmDialog('Akhiri tanpa menyelesaikan?', 'Sesi dicatat sebagai ditinggalkan dan tidak dihitung di analitik.', 'Akhiri sesi')) await save('abandoned');
    },
  });
  return () => { clearInterval(timer); root.removeEventListener('input', input); off(); };
}
