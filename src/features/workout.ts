import { t } from '../i18n';
import { clock, dayLabel, n } from '../app/format';
import { data, resetStore } from '../app/store';
import { backend } from '../data';
import { UncertainError } from '../data/backend';
import { clearDraft, loadDraft, saveDraft } from '../data/draft';
import { DomainError } from '../domain/reducer';
import { completedSessions, dateKey, draftRecords, draftSetError, draftToSets, fromKg, lastPerformance, num, uid } from '../domain/rules';
import type { Draft, DraftEntry, DraftSet, Exercise, Snapshot } from '../domain/types';
import { celebrate } from '../ui/celebrate';
import { confirmDialog, errorText, toast } from '../ui/feedback';
import { $, $$, html, mount, onAct } from '../ui/html';
import { icon } from '../ui/icons';
import { go } from '../ui/router';
import { pickExercise } from './planner';
import { formGuide } from './exercise-detail';

const LONG_MS = 3 * 3600_000, IDLE_MS = 3600_000;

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
      toast(t('Finish or discard the workout in progress first.'));
      go('#/latihan');
      return;
    }
    const sch = db.schedules.find((s) => s.id === from.scheduleId);
    const routine = db.routines.find((r) => r.id === (sch?.routine_id ?? from.routineId));
    const draft: Draft = {
      session_id: uid(), owner_id: db.profile.user_id, schedule_id: sch?.id ?? null, title: routine?.title ?? t('Free workout'),
      started_at: new Date().toISOString(), pending: null,
      entries: (routine?.items ?? []).flatMap((it) => {
        const e = db.exercises.find((x) => x.id === it.exercise_id);
        return e ? [entry(db, e, it.planned_sets, it.rest_seconds)] : [];
      }),
    };
    await saveDraft(draft);
    go('#/latihan');
  } catch (e) {
    toast(t('Could not start the workout: {msg}', { msg: errorText(e) }), 'error');
  }
}

export async function workout(root: HTMLElement) {
  const db = await data();
  const me = db.profile.user_id;
  let draft: Draft | undefined;
  try { draft = await loadDraft(me); } catch {
    mount(root, html`<main class="focus"><h1>${t('The draft cannot be read')}</h1><p>${t('Browser storage refused access. Reload the page; we will not overwrite your data.')}</p><a class="btn" href="#/dashboard">${t('Back to dashboard')}</a></main>`);
    return () => undefined;
  }
  if (!draft) {
    mount(root, html`<main class="focus"><h1>${t('No workout in progress')}</h1><p>${t('Start one from the dashboard, a routine, or the calendar.')}</p><a class="btn" href="#/dashboard">${t('Back to dashboard')}</a></main>`);
    return () => undefined;
  }
  const d = draft;
  const wu = db.profile.weight_unit, du = db.profile.distance_unit;
  let restEnd = 0, restTotal = 0, busy = false, keepGoing = false;
  const openForm = new Set<string>(); // kartu teknik yang sedang dibuka
  const touch = () => { d.active_at = new Date().toISOString(); };
  // Sesi yang lupa ditutup: durasi dihitung sampai isian terakhir, bukan sampai tombol ditekan.
  const endedAt = () => (d.active_at && Date.now() - +new Date(d.active_at) > IDLE_MS ? d.active_at : new Date().toISOString());

  const status = (ok: boolean) => {
    const el = root.querySelector('.save-status');
    if (!el) return;
    el.textContent = t(ok ? 'Draft saved on this device' : 'Draft NOT saved. Do not close this page.');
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
        <a class="back" href="#/dashboard">${icon('left')} ${t('Dashboard')}</a>
        <span class="timer" aria-label="${t('Workout duration')}">00:00</span>
        <button class="btn" data-act="finish">${t(d.pending ? 'Try saving again' : 'Finish')}</button>
        <div class="progress" role="progressbar" aria-label="${t('Sets completed')}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${total ? (done / total) * 100 : 0}%"></i></div>
      </header>
      <h1>${d.title}</h1>
      <p class="save-status" role="status">${t('Draft saved on this device')}</p>
      ${d.pending && html`<div class="warn" role="alert"><p><strong>${t('Not confirmed as saved yet.')}</strong> ${t('Your results are safe on this device and locked until the server answers.')}</p><button class="btn small ghost" data-act="unlock">${t('Edit again')}</button></div>`}
      <div class="warn longrun" role="status" hidden><p><strong>${t('This workout has been running for more than 3 hours.')}</strong> ${t('Forgot to finish it? If you have been away for over an hour, the duration stops at your last entry.')}</p>
        <div class="row tight"><button class="btn small" data-act="finish" ${lock}>${t('Finish')}</button><button class="btn small ghost" data-act="abandon" ${lock}>${t('End without finishing')}</button><button class="btn small ghost" data-act="keep">${t('Keep going')}</button></div></div>
      ${d.entries.map((e, ei) => {
        const timed = e.metric_kind === 'duration';
        const last = lastPerformance(db.sessions, e.exercise_id, d.session_id);
        return html`<section class="entry" data-e="${ei}">
          <div class="between"><h2>${e.name}</h2><div class="row tight nowrap"><button class="btn small ghost formbtn" data-act="form" aria-expanded="${openForm.has(e.key)}">${icon('eye')} ${t(openForm.has(e.key) ? 'Hide form' : 'Form')}</button><button class="iconbtn" data-act="removeEntry" aria-label="${t('Remove {name}', { name: e.name })}" ${lock}>${icon('x')}</button></div></div>
          ${openForm.has(e.key) && formGuide(db.exercises.find((x) => x.id === e.exercise_id))}
          ${last && html`<p class="lasttime">${t('Last time ({date}): {sets}', {
            date: dayLabel(dateKey(new Date(last.at), db.profile.timezone), { day: 'numeric', month: 'short' }),
            sets: last.sets.map((x) => (x.metric_kind === 'duration' ? clock(x.duration_s ?? 0) : `${x.reps} × ${n(fromKg(x.load_kg ?? 0, wu))} ${wu}`)).join(', '),
          })}</p>`}
          <div class="sethead"><span>${t('Set')}</span><span>${timed ? t('Seconds') : t('Load ({unit})', { unit: wu })}</span><span>${timed ? t('Distance ({unit})', { unit: du }) : t('Reps')}</span><span></span></div>
          ${e.sets.map((s, si) => html`<div class="setrow ${s.done ? 'done' : ''} ${records.has(s.id) ? 'is-pr' : ''}" data-s="${si}">
            <span>${records.has(s.id) ? html`<b class="prmark">${t('Record')}</b>` : si + 1}</span>
            <input inputmode="decimal" data-f="${timed ? 'duration' : 'load'}" value="${timed ? s.duration : s.load}" aria-label="${t(timed ? 'Duration in seconds, set {n} {name}' : 'Load, set {n} {name}', { n: si + 1, name: e.name })}" ${s.done || d.pending ? 'readonly' : ''}>
            <input inputmode="decimal" data-f="${timed ? 'distance' : 'reps'}" value="${timed ? s.distance : s.reps}" aria-label="${t(timed ? 'Distance, set {n} {name}' : 'Reps, set {n} {name}', { n: si + 1, name: e.name })}" ${s.done || d.pending ? 'readonly' : ''}>
            <button class="check" data-act="toggle" aria-pressed="${s.done}" aria-label="${t('Complete set {n} {name}', { n: si + 1, name: e.name })}" ${lock}>${icon('check')}</button>
          </div>`)}
          <div class="row tight"><button class="btn small ghost" data-act="addSet" ${lock}>${t('Add set')}</button>
          ${e.sets.length > 1 && html`<button class="btn small ghost" data-act="removeSet" ${lock}>${t('Remove last set')}</button>`}</div>
        </section>`;
      })}
      ${!d.entries.length && html`<p class="empty">${t('Add your first exercise to start logging.')}</p>`}
      <button class="btn ghost wide" data-act="add" ${lock}>${icon('plus')} ${t('Add exercise')}</button>
      <button class="btn ghost wide abandon" data-act="abandon" ${lock}>${icon('x')} ${t('End without finishing')}</button>
      <div class="rest" hidden><div class="fill"></div><span>${t('Rest')} <strong></strong></span><span class="row tight"><button data-act="more">${t('+15 sec')}</button><button data-act="skip">${t('Skip')}</button></span><span class="sr" aria-live="assertive"></span></div>
    </main>`);
    tick();
  };

  function tick() {
    const timer = root.querySelector('.timer');
    const elapsed = Date.now() - +new Date(d.started_at);
    if (timer) timer.textContent = clock(elapsed / 1000);
    const long = root.querySelector<HTMLElement>('.longrun');
    if (long) long.hidden = keepGoing || elapsed < LONG_MS;
    const box = root.querySelector<HTMLElement>('.rest');
    if (!box) return;
    const left = Math.ceil((restEnd - Date.now()) / 1000);
    if (restEnd && left <= 0) { restEnd = 0; $('[aria-live]', box).textContent = t('Rest is over.'); toast(t('Rest is over. On to the next set.')); navigator.vibrate?.(200); }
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
        started_at: d.started_at, ended_at: endedAt(), sets: draftToSets(d, wu, du),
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
    await clearDraft(me).catch(() => toast(t('Saved, but the local draft was not removed.'), 'error'));
    resetStore();
    if (completed) celebrate();
    toast(completed ? t('Session saved: {sets} sets, {volume} {unit}.', { sets: sets.length, volume: n(fromKg(sets.reduce((a, s) => a + (s.reps ?? 0) * (s.load_kg ?? 0), 0), wu)), unit: wu }) + (records ? ` ${t('New records: {n}!', { n: records })}` : '') : t('Session ended.'));
    go('#/dashboard');
  }

  draw();
  const timer = setInterval(tick, 500);
  const input = (ev: Event) => {
    const el = ev.target as HTMLInputElement;
    if (!el.dataset.f || d.pending) return;
    const s = d.entries[Number(el.closest<HTMLElement>('.entry')!.dataset.e)]!.sets[Number(el.closest<HTMLElement>('.setrow')!.dataset.s)]!;
    s[el.dataset.f as 'reps'] = el.value;
    touch();
    void persist();
  };
  root.addEventListener('input', input);
  const at = (b: HTMLElement) => Number(b.closest<HTMLElement>('.entry')!.dataset.e);
  const redraw = () => { touch(); draw(); void persist(); };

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
      if (record) toast(t('New record for {name}: {value}!', { name: e.name, value: record === 'load' ? `${n(num(s.load))} ${wu}` : record === 'reps' ? t('{n} reps', { n: n(num(s.reps)) }) : clock(num(s.duration)) }));
      if (s.done) root.querySelector(`.entry[data-e="${d.entries.indexOf(e)}"] .setrow[data-s="${e.sets.indexOf(s)}"]`)?.classList.add('just-done');
    },
    addSet: (b) => { const e = d.entries[at(b)]!; e.sets.push({ ...(e.sets[e.sets.length - 1] ?? blank()), id: uid(), done: false }); redraw(); },
    removeSet: (b) => { d.entries[at(b)]!.sets.pop(); redraw(); },
    removeEntry: async (b) => {
      const i = at(b);
      if (await confirmDialog(t('Remove {name}?', { name: d.entries[i]!.name }), t('Sets already logged for this exercise are removed too.'), t('Remove'))) { d.entries.splice(i, 1); redraw(); }
    },
    add: () => pickExercise(db.exercises, (e) => { d.entries.push(entry(db, e, 3, db.preferences.default_rest_seconds)); redraw(); }),
    form: (b) => {
      const { key } = d.entries[at(b)]!;
      if (!openForm.delete(key)) openForm.add(key);
      draw(); // hanya tampilan: tidak dihitung sebagai aktivitas
      root.querySelector<HTMLElement>(`.entry[data-e="${d.entries.findIndex((x) => x.key === key)}"] .formbtn`)?.focus({ preventScroll: true });
    },
    keep: () => { keepGoing = true; tick(); },
    more: () => { restEnd += 15000; restTotal += 15; tick(); },
    skip: () => { restEnd = 0; tick(); },
    unlock: () => { d.pending = null; redraw(); },
    finish: async () => {
      if (d.pending) return void save('completed');
      const n_ = d.entries.flatMap((e) => e.sets);
      const checked = n_.filter((s) => s.done).length;
      if (!checked) return toast(t('Check off at least one set before finishing.'), 'error');
      if (checked < n_.length && !(await confirmDialog(t('Finish workout?'), t('Unchecked sets will not be saved: {n}.', { n: n_.length - checked }), t('Finish')))) return;
      await save('completed');
    },
    abandon: async () => {
      if (await confirmDialog(t('End without finishing?'), t('The session is marked abandoned and left out of analytics.'), t('End session'))) await save('abandoned');
    },
  });
  return () => { clearInterval(timer); root.removeEventListener('input', input); off(); };
}
