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
  const title = (id: string) => db.routines.find((r) => r.id === id)?.title ?? 'Rutinitas';
  const left = Math.max(0, target - thisWeek.length);

  mount(root, html`
    <h1 class="page-title">Halo, ${profile.display_name}</h1>
    ${draft
      ? html`<section class="resume"><div><h2>${draft.title} sedang berjalan</h2><p>${draft.entries.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0)} set sudah dicentang. ${draft.pending ? 'Belum dikonfirmasi tersimpan.' : 'Draf ada di perangkat ini.'}</p></div>
          <a class="btn dark big" href="#/latihan">${icon('play')} Lanjutkan</a></section>`
      : html`<section class="resume idle"><div><h2>${next[0]?.date === today ? `Hari ini: ${title(next[0].routine_id)}` : 'Siap latihan?'}</h2><p>Mulai dari rutinitas, atau bebas tambah latihan sambil jalan.</p></div>
          <div class="row">${next[0]?.date === today && html`<button class="btn dark big" data-act="start" data-s="${next[0].id}">${icon('play')} Mulai jadwal</button>`}
          <button class="btn big ${next[0]?.date === today ? 'ghost onhero' : 'dark'}" data-act="free">Latihan bebas</button></div></section>`}

    <section class="week" aria-labelledby="wk">
      <div class="between"><h2 id="wk">Minggu ini</h2>
        <div class="target"><span>${thisWeek.length} dari ${target} sesi</span>
          <button class="iconbtn" data-act="target" data-v="${target - 1}" aria-label="Turunkan target" ${target <= 1 ? 'disabled' : ''}>−</button>
          <button class="iconbtn" data-act="target" data-v="${target + 1}" aria-label="Naikkan target" ${target >= 14 ? 'disabled' : ''}>+</button></div></div>
      <div class="meter" role="progressbar" aria-label="Progres target mingguan" aria-valuemin="0" aria-valuemax="${target}" aria-valuenow="${Math.min(thisWeek.length, target)}">
        ${Array.from({ length: target }, (_, i) => html`<i class="${i < thisWeek.length ? 'on' : ''}"></i>`)}</div>
      <p class="muted">${left ? `${left} sesi lagi untuk mencapai target.` : 'Target minggu ini tercapai.'}</p>
      <ol class="days">${days.map((d) => {
        const c = thisWeek.filter((s) => keyOf(s.started_at) === d);
        return html`<li class="${c.length ? 'on' : ''} ${d === today ? 'today' : ''}"><span>${dayLabel(d, { weekday: 'short' })}</span><strong>${dayLabel(d, { day: 'numeric' })}</strong><span class="sr">${c.length} sesi</span></li>`;
      })}</ol>
      <p class="weekvol"><strong>${weight(thisWeek.reduce((a, s) => a + sessionVolume(s), 0), profile)}</strong> volume minggu ini</p>
    </section>

    <div class="split">
      <section><div class="between"><h2>Jadwal berikutnya</h2><a href="#/kalender">Kalender</a></div>
        ${next.length ? html`<ul class="list">${next.map((s) => html`<li><div><strong>${title(s.routine_id)}</strong><span>${s.date === today ? 'Hari ini' : dayLabel(s.date)}${s.time && `, ${s.time}`}</span></div>
          <button class="btn small" data-act="start" data-s="${s.id}">Mulai</button></li>`)}</ul>`
          : html`<p class="empty">Belum ada jadwal dalam 30 hari. <a href="#/kalender">Jadwalkan latihan</a></p>`}</section>
      <section><div class="between"><h2>Aktivitas terakhir</h2><a href="#/analitik">Semua riwayat</a></div>
        ${done.length ? html`<ul class="list">${done.slice(0, 4).map((s) => html`<li><div><strong>${s.title}</strong><span>${dayLabel(keyOf(s.started_at))}, ${minutes(s.started_at, s.ended_at)}, ${n(s.sets.length)} set</span></div><span class="num">${weight(sessionVolume(s), profile)}</span></li>`)}</ul>`
          : html`<p class="empty">Riwayatmu muncul di sini setelah sesi pertama selesai.</p>`}</section>
    </div>`);

  return onAct(root, {
    free: () => void beginWorkout(db, {}),
    start: (b) => void beginWorkout(db, { scheduleId: b.dataset.s }),
    target: (b) => void act({ op: 'update_profile', payload: { weekly_target_count: Number(b.dataset.v) } }, 'Target mingguan diperbarui.'),
  });
}
