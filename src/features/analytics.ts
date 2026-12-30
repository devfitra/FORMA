import { deleteSession, editSession } from './session-edit';
import { locale, muscleName, t } from '../i18n';
import { clock, dayLabel, minutes, n, weight } from '../app/format';
import { data } from '../app/store';
import { addDays, completedSessions, dateKey, fromKg, fromMeters, personalRecords, sessionVolume, weekStart } from '../domain/rules';
import { MUSCLES, type Session, type SetRecord } from '../domain/types';
import { $, $$, html, mount, onAct } from '../ui/html';

const TABS = [['progress', 'Progress'], ['history', 'History'], ['pr', 'Records'], ['stats', 'Stats']] as const;
let tab: string = 'progress';
let chosen = '';

// Angka ringkas di atas batang (13,9 rb); nilai lengkap tetap ada di aria-label.
const short = (v: number) => new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(v);
function bars(points: { label: string; value: number }[], unit: string) {
  const max = Math.max(1, ...points.map((p) => p.value));
  return html`<div class="bars" role="img" aria-label="${points.map((p) => `${p.label}: ${n(p.value)} ${unit}`).join('; ')}">
    ${points.map((p) => html`<div><span>${p.value ? short(p.value) : ''}</span><i style="height:${(p.value / max) * 100}%"></i><small>${p.label}</small></div>`)}</div>`;
}

export async function analytics(root: HTMLElement) {
  const db = await data();
  const p = db.profile, wu = p.weight_unit;
  const done = completedSessions(db.sessions).sort((a, b) => b.started_at.localeCompare(a.started_at));
  const key = (s: Session) => dateKey(new Date(s.started_at), p.timezone);
  const describe = (x: SetRecord) => x.metric_kind === 'duration'
    ? `${clock(x.duration_s ?? 0)}${x.distance_m ? `, ${n(fromMeters(x.distance_m, p.distance_unit))} ${p.distance_unit}` : ''}`
    : `${x.reps} × ${weight(x.load_kg ?? 0, p)}`;

  const exercises = [...new Map(done.flatMap((s) => s.sets).map((x) => [x.exercise_id, x])).values()].sort((a, b) => a.exercise_name.localeCompare(b.exercise_name));
  const progress = () => {
    const monday = weekStart(dateKey(new Date(), p.timezone));
    const weeks = Array.from({ length: 8 }, (_, i) => addDays(monday, (i - 7) * 7));
    const ex = exercises.find((e) => e.exercise_id === chosen) ?? exercises[0]!;
    chosen = ex.exercise_id;
    const timed = ex.metric_kind === 'duration';
    const trend = done.filter((s) => s.sets.some((x) => x.exercise_id === chosen)).slice(0, 8).reverse().map((s) => ({
      label: dayLabel(key(s), { day: 'numeric', month: 'numeric' }),
      value: Math.max(...s.sets.filter((x) => x.exercise_id === chosen).map((x) => (timed ? x.duration_s ?? 0 : fromKg(x.load_kg ?? 0, wu)))),
    }));
    return html`<h2>${t('Volume per week ({unit})', { unit: wu })}</h2>
      ${bars(weeks.map((w) => ({ label: dayLabel(w, { day: 'numeric', month: 'numeric' }), value: Math.round(fromKg(done.filter((s) => weekStart(key(s)) === w).reduce((a, s) => a + sessionVolume(s), 0), wu)) })), wu)}
      <div class="between"><h2>${t(timed ? 'Longest duration per session' : 'Heaviest load per session')} (${timed ? t('seconds') : wu})</h2>
      <label class="inline">${t('Exercise')}<select id="ex">${exercises.map((e) => html`<option value="${e.exercise_id}" ${e.exercise_id === chosen ? 'selected' : ''}>${e.exercise_name}</option>`)}</select></label></div>
      ${bars(trend, timed ? t('seconds') : wu)}`;
  };
  const history = () => html`${done.map((s) => html`<details><summary><strong>${s.title}</strong><span>${dayLabel(key(s), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${minutes(s.started_at, s.ended_at)}</span><span class="num">${weight(sessionVolume(s), p)}</span></summary>
    ${[...new Set(s.sets.map((x) => x.exercise_id))].map((id) => { const sets = s.sets.filter((x) => x.exercise_id === id); return html`<div class="hist"><strong>${sets[0]!.exercise_name}</strong><ol>${sets.map((x) => html`<li>${describe(x)}</li>`)}</ol></div>`; })}
    <div class="row tight histacts"><button class="btn small ghost" data-act="editSession" data-id="${s.id}">${t('Edit')}</button><button class="btn small ghost" data-act="deleteSession" data-id="${s.id}">${t('Delete')}</button></div></details>`)}`;
  const KIND = { load: t('Heaviest load'), reps: t('Most reps'), duration: t('Longest duration'), volume: t('Best set volume') };
  const pr = () => {
    const all = personalRecords(db.sessions);
    return html`<p class="muted">${t('Records come only from sets you actually logged.')}</p><ul class="grid">${[...new Set(all.map((r) => r.exercise_id))].map((id) => {
      const rs = all.filter((r) => r.exercise_id === id);
      return html`<li><strong>${rs[0]!.name}</strong>${rs.map((r) => html`<div class="pr"><span>${KIND[r.kind]}</span><b>${r.kind === 'duration' ? clock(r.value) : r.kind === 'reps' ? n(r.value) : weight(r.value, p)}</b><span>${dayLabel(dateKey(new Date(r.at), p.timezone), { day: 'numeric', month: 'short' })}</span></div>`)}</li>`;
    })}</ul>`;
  };
  const stats = () => {
    const sets = done.flatMap((s) => s.sets);
    const per = MUSCLES.map((m) => ({ m, c: sets.filter((x) => x.muscle === m).length })).filter((x) => x.c).sort((a, b) => b.c - a.c);
    return html`<dl class="stats">
      <div><dt>${t('Sessions completed')}</dt><dd>${n(done.length)}</dd></div><div><dt>${t('Total sets')}</dt><dd>${n(sets.length)}</dd></div>
      <div><dt>${t('Total volume')}</dt><dd>${weight(done.reduce((a, s) => a + sessionVolume(s), 0), p)}</dd></div>
      <div><dt>${t('Training time')}</dt><dd>${t('{n} hr', { n: n(done.reduce((a, s) => a + (+new Date(s.ended_at) - +new Date(s.started_at)), 0) / 3600000) })}</dd></div></dl>
      <h2>${t('Sets per muscle group')}</h2><ul class="hbars">${per.map((x) => html`<li><span>${muscleName(x.m)}</span><i style="width:${(x.c / per[0]!.c) * 100}%"></i><b>${x.c}</b></li>`)}</ul>`;
  };
  const views: Record<string, () => unknown> = { progress, history, pr, stats };

  mount(root, html`<h1 class="page-title">${t('Analytics')}</h1>
    <div role="tablist" aria-label="${t('Analytics')}" class="tabs">${TABS.map(([id, label]) => html`<button role="tab" id="t-${id}" aria-controls="panel" data-act="tab" data-v="${id}">${t(label)}</button>`)}</div>
    <div id="panel" role="tabpanel" tabindex="0"></div>`);
  const draw = () => {
    $$('[role=tab]', root).forEach((b) => { const on = b.dataset.v === tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    const panel = $('#panel', root);
    panel.setAttribute('aria-labelledby', `t-${tab}`);
    mount(panel, done.length ? html`${views[tab]!()}` : html`<p class="empty">${t('No data yet. Finish a workout to see analytics.')}</p><a class="btn" href="#/dashboard">${t('Start workout')}</a>`);
  };
  draw();
  root.addEventListener('change', (e) => { const el = e.target as HTMLSelectElement; if (el.id === 'ex') { chosen = el.value; draw(); } });
  $('[role=tablist]', root).addEventListener('keydown', (e) => {
    const ids = TABS.map((t) => t[0] as string);
    let i = ids.indexOf(tab);
    if (e.key === 'ArrowRight') i = (i + 1) % ids.length;
    else if (e.key === 'ArrowLeft') i = (i + ids.length - 1) % ids.length;
    else if (e.key === 'Home') i = 0;
    else if (e.key === 'End') i = ids.length - 1;
    else return;
    e.preventDefault();
    tab = ids[i]!;
    draw();
    $(`#t-${tab}`, root).focus();
  });
  const session = (b: HTMLElement) => db.sessions.find((s) => s.id === b.dataset.id)!;
  return onAct(root, {
    tab: (b) => { tab = b.dataset.v!; draw(); },
    editSession: (b) => editSession(session(b), p),
    deleteSession: (b) => void deleteSession(session(b)),
  });
}
