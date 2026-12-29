import { t } from '../i18n';
import { dayLabel } from '../app/format';
import { act, data } from '../app/store';
import { addDays, dateKey, uid, weekStart } from '../domain/rules';
import { confirmDialog, dialog } from '../ui/feedback';
import { $, html, mount, onAct } from '../ui/html';
import { icon } from '../ui/icons';
import { go } from '../ui/router';
import { beginWorkout } from './workout';

let view: 'month' | 'agenda' = 'month';
let cursor = '';

export async function calendar(root: HTMLElement) {
  const db = await data();
  const tz = db.profile.timezone;
  const today = dateKey(new Date(), tz);
  cursor ||= today;
  const narrow = matchMedia('(max-width: 479px)');
  const title = (id: string) => db.routines.find((r) => r.id === id)?.title ?? t('Routine');
  const items = [
    ...db.schedules.filter((s) => s.status !== 'completed').map((s) => ({ date: s.date, time: s.time, label: title(s.routine_id), status: s.status as string, id: s.id })),
    ...db.sessions.map((s) => ({ date: dateKey(new Date(s.started_at), tz), time: null as string | null, label: s.title, status: s.status === 'completed' ? 'completed' : 'abandoned', id: s.id })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '99').localeCompare(b.time ?? '99'));
  const STATUS: Record<string, string> = { planned: t('Scheduled'), completed: t('Completed'), cancelled: t('Cancelled'), abandoned: t('Abandoned') };
  const on = (d: string) => items.filter((i) => i.date === d);

  const row = (i: (typeof items)[number]) => html`<li class="ev ${i.status}"><div><strong>${i.label}</strong><span>${STATUS[i.status]}${i.time && `, ${i.time}`}</span></div>
    ${i.status === 'planned' && html`<span class="row tight"><button class="btn small" data-act="start" data-id="${i.id}">${t('Start')}</button><button class="btn small ghost" data-act="cancel" data-id="${i.id}">${t('Cancel')}</button></span>`}</li>`;

  const openDay = (d: string) => {
    const dlg = dialog(dayLabel(d, { weekday: 'long', day: 'numeric', month: 'long' }), html`
      ${on(d).length ? html`<ul class="list">${on(d).map(row)}</ul>` : html`<p class="empty">${t('Nothing on this date yet.')}</p>`}
      ${d >= today && html`<button class="btn wide" data-add>${t('Schedule on this date')}</button>`}`);
    onAct(dlg.el, handlers(dlg.close));
    dlg.el.querySelector('[data-add]')?.addEventListener('click', () => { dlg.close(); schedule(d); });
  };
  const schedule = (d: string) => {
    const routines = db.routines.filter((r) => !r.archived);
    if (!routines.length) {
      const dlg = dialog(t('Schedule a workout'), html`<p>${t('Create a routine first, then schedule it here.')}</p><button class="btn wide" data-go>${t('Create routine')}</button>`);
      $('[data-go]', dlg.el).addEventListener('click', () => { dlg.close(); go('#/rutinitas/baru'); });
      return;
    }
    const dlg = dialog(t('Schedule a workout'), html`<form class="stack">
      <label>${t('Routine')}<select name="routine">${routines.map((r) => html`<option value="${r.id}">${r.title}</option>`)}</select></label>
      <label>${t('Date')}<input type="date" name="date" value="${d}" min="${today}" required></label>
      <label>${t('Time (optional)')}<input type="time" name="time"></label>
      <button class="btn" type="submit">${t('Save schedule')}</button></form>`);
    const form = $<HTMLFormElement>('form', dlg.el);
    const id = uid();
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const f = new FormData(form);
      const date = String(f.get('date'));
      cursor = date || cursor;
      if (await act({ op: 'save_schedule', payload: { id, routine_id: String(f.get('routine')), date, time: String(f.get('time')) || null, timezone: tz } }, t('Schedule saved.'))) dlg.close();
    });
  };

  function handlers(close: () => void = () => undefined) {
    return {
      start: (b: HTMLElement) => { close(); void beginWorkout(db, { scheduleId: b.dataset.id }); },
      cancel: async (b: HTMLElement) => {
        close();
        if (await confirmDialog(t('Cancel this schedule?'), t('It will no longer show as an upcoming workout.'), t('Cancel schedule')))
          await act({ op: 'cancel_schedule', payload: { id: b.dataset.id! } }, t('Schedule cancelled.'));
      },
    };
  }

  const draw = () => {
    const first = cursor.slice(0, 8) + '01';
    const start = weekStart(first);
    let body;
    if (view === 'agenda') {
      const rows = items.filter((i) => i.date.slice(0, 7) === cursor.slice(0, 7));
      body = rows.length ? html`<ul class="list agenda">${rows.map((i) => html`<li class="agenda-day"><time>${dayLabel(i.date)}</time><ul class="list">${row(i)}</ul></li>`)}</ul>` : html`<p class="empty">${t('Nothing in the agenda this month.')}</p>`;
    } else if (narrow.matches) {
      const mon = weekStart(cursor);
      body = html`<ul class="weeklist">${[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const d = addDays(mon, i);
        return html`<li><button data-act="day" data-d="${d}" class="${d === today ? 'today' : ''}"><strong>${dayLabel(d)}</strong>
          <span>${on(d).length ? on(d).map((x) => html`<em class="${x.status}">${x.label}</em>`) : t('Empty')}</span></button></li>`;
      })}</ul>`;
    } else {
      const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
      body = html`<div class="month"><div class="dow">${[0, 1, 2, 3, 4, 5, 6].map((i) => html`<span>${dayLabel(addDays(start, i), { weekday: 'short' })}</span>`)}</div>
        <div class="cells">${cells.map((d) => html`<button data-act="day" data-d="${d}" class="${d.slice(0, 7) !== cursor.slice(0, 7) ? 'out' : ''} ${d === today ? 'today' : ''}" aria-label="${t('{date}, items: {n}', { date: dayLabel(d, { day: 'numeric', month: 'long' }), n: on(d).length })}">
          <b>${Number(d.slice(8))}</b>${on(d).slice(0, 2).map((x) => html`<em class="${x.status}">${x.label}</em>`)}${on(d).length > 2 && html`<small>+${on(d).length - 2}</small>`}</button>`)}</div></div>`;
    }
    const week = view === 'month' && narrow.matches;
    const heading = week ? `${dayLabel(weekStart(cursor), { day: 'numeric', month: 'short' })} – ${dayLabel(addDays(weekStart(cursor), 6), { day: 'numeric', month: 'short' })}` : dayLabel(first, { month: 'long', year: 'numeric' });
    mount(root, html`<div class="between head"><h1 class="page-title">${t('Calendar')}</h1><button class="btn" data-act="add">${icon('plus')} ${t('Schedule')}</button></div>
      <div class="between calbar"><div class="row tight"><button class="iconbtn" data-act="nav" data-d="-1" aria-label="${t('Previous')}">${icon('left')}</button><h2>${heading}</h2><button class="iconbtn" data-act="nav" data-d="1" aria-label="${t('Next')}">${icon('right')}</button></div>
        <div class="chips"><button data-act="view" data-v="month" aria-pressed="${view === 'month'}">${t(narrow.matches ? 'Week' : 'Month')}</button><button data-act="view" data-v="agenda" aria-pressed="${view === 'agenda'}">${t('Agenda')}</button></div></div>${body}`);
  };
  draw();
  narrow.addEventListener('change', draw);
  const off = onAct(root, {
    ...handlers(),
    add: () => schedule(cursor < today ? today : cursor),
    day: (b) => openDay(b.dataset.d!),
    view: (b) => { view = b.dataset.v as typeof view; draw(); },
    nav: (b) => {
      const by = Number(b.dataset.d);
      if (view === 'month' && narrow.matches) cursor = addDays(cursor, 7 * by);
      else { const d = new Date(cursor.slice(0, 8) + '01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + by); cursor = d.toISOString().slice(0, 10); }
      draw();
    },
  });
  return () => { off(); narrow.removeEventListener('change', draw); };
}
