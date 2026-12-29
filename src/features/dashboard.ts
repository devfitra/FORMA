import { t } from '../i18n';
import { dayLabel, minutes, n, weight } from '../app/format';
import { act, data } from '../app/store';
import { loadDraft } from '../data/draft';
import { addDays, completedSessions, dateKey, sessionVolume, upcoming, weekStart } from '../domain/rules';
import { html, mount, onAct } from '../ui/html';
import { icon } from '../ui/icons';
import { beginWorkout } from './workout';

export async function dashboard(root: HTMLElement) {
  const db = await data();
  const { profile, preferences } = db;
  const draft = await loadDraft(profile.user_id).catch(() => undefined);
  const today = dateKey(new Date(), profile.timezone);
  const monday = weekStart(today);
  const done = completedSessions(db.sessions).sort((a, b) => b.started_at.localeCompare(a.started_at));
  const keyOf = (iso: string) => dateKey(new Date(iso), profile.timezone);
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
  const thisWeek = done.filter((s) => days.includes(keyOf(s.started_at)));
  const target = preferences.weekly_target_count;
  const next = upcoming(db.schedules, today);
  const title = (id: string) => db.routines.find((r) => r.id === id)?.title ?? t('Routine');
  const left = Math.max(0, target - thisWeek.length);

  mount(root, html`
    <h1 class="page-title">${t('Hi, {name}', { name: profile.display_name })}</h1>
    ${draft
      ? html`<section class="resume"><div><h2>${t('{title} in progress', { title: draft.title })}</h2><p>${t('Sets checked: {n}.', { n: draft.entries.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0) })} ${t(draft.pending ? 'Not confirmed as saved yet.' : 'The draft is on this device.')}</p></div>
          <a class="btn dark big" href="#/latihan">${icon('play')} ${t('Resume')}</a></section>`
      : html`<section class="resume idle"><div><h2>${next[0]?.date === today ? t('Today: {title}', { title: title(next[0].routine_id) }) : t('Ready to train?')}</h2><p>${t('Start from a routine, or add exercises as you go.')}</p></div>
          <div class="row">${next[0]?.date === today && html`<button class="btn dark big" data-act="start" data-s="${next[0].id}">${icon('play')} ${t('Start scheduled')}</button>`}
          <button class="btn big ${next[0]?.date === today ? 'ghost onhero' : 'dark'}" data-act="free">${t('Free workout')}</button></div></section>`}

    <section class="week" aria-labelledby="wk">
      <div class="between"><h2 id="wk">${t('This week')}</h2>
        <div class="target"><span>${t('{done} of {target} sessions', { done: thisWeek.length, target })}</span>
          <button class="iconbtn" data-act="target" data-v="${target - 1}" aria-label="${t('Lower target')}" ${target <= 1 ? 'disabled' : ''}>−</button>
          <button class="iconbtn" data-act="target" data-v="${target + 1}" aria-label="${t('Raise target')}" ${target >= 14 ? 'disabled' : ''}>+</button></div></div>
      <div class="meter" role="progressbar" aria-label="${t('Weekly target progress')}" aria-valuemin="0" aria-valuemax="${target}" aria-valuenow="${Math.min(thisWeek.length, target)}">
        ${Array.from({ length: target }, (_, i) => html`<i class="${i < thisWeek.length ? 'on' : ''}"></i>`)}</div>
      <p class="muted">${left ? t('Sessions left to hit your target: {n}.', { n: left }) : t('Weekly target reached.')}</p>
      <ol class="days">${days.map((d) => {
        const c = thisWeek.filter((s) => keyOf(s.started_at) === d);
        return html`<li class="${c.length ? 'on' : ''} ${d === today ? 'today' : ''}"><span>${dayLabel(d, { weekday: 'short' })}</span><strong>${dayLabel(d, { day: 'numeric' })}</strong><span class="sr">${t('Sessions: {n}', { n: c.length })}</span></li>`;
      })}</ol>
      <p class="weekvol"><strong>${weight(thisWeek.reduce((a, s) => a + sessionVolume(s), 0), profile)}</strong> ${t('volume this week')}</p>
    </section>

    <div class="split">
      <section><div class="between"><h2>${t('Up next')}</h2><a href="#/kalender">${t('Calendar')}</a></div>
        ${next.length ? html`<ul class="list">${next.map((s) => html`<li><div><strong>${title(s.routine_id)}</strong><span>${s.date === today ? t('Today') : dayLabel(s.date)}${s.time && `, ${s.time}`}</span></div>
          <button class="btn small" data-act="start" data-s="${s.id}">${t('Start')}</button></li>`)}</ul>`
          : html`<p class="empty">${t('Nothing scheduled in the next 30 days.')} <a href="#/kalender">${t('Schedule a workout')}</a></p>`}</section>
      <section><div class="between"><h2>${t('Recent activity')}</h2><a href="#/analitik">${t('All history')}</a></div>
        ${done.length ? html`<ul class="list">${done.slice(0, 4).map((s) => html`<li><div><strong>${s.title}</strong><span>${dayLabel(keyOf(s.started_at))}, ${minutes(s.started_at, s.ended_at)}, ${t('Sets: {n}', { n: n(s.sets.length) })}</span></div><span class="num">${weight(sessionVolume(s), profile)}</span></li>`)}</ul>`
          : html`<p class="empty">${t('Your history shows up here after your first session.')}</p>`}</section>
    </div>`);

  return onAct(root, {
    free: () => void beginWorkout(db, {}),
    start: (b) => void beginWorkout(db, { scheduleId: b.dataset.s }),
    target: (b) => void act({ op: 'update_profile', payload: { weekly_target_count: Number(b.dataset.v) } }, t('Weekly target updated.')),
  });
}
