import { heading, esc, date, number, empty } from "../ui.js";
import { calendarDays, weekView, routineSchedule } from "../schedule.js";
export const bindDashboard = () => {};
import { greeting } from "../profile-model.js";
import { recentVolume, sessionSets, completedWorkout } from "../model.js";
import { APP_VERSION, APP_COMMIT } from "../app-version.js";
export function dashboard({ store, exercises, routines = [] }) {
  const state = store.state;
  const completed = state.sessions
    .filter(completedWorkout)
    .sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));
  const active = state.sessions.filter((s) => !s.endedAt);
  const volume = recentVolume(state, exercises);
  const today = new Date();
  const routine = routines.find((r) => r.id === state.routine) || routines[0];
  const days = calendarDays(weekView(state.profile), today);
  const daySessions = (d) =>
    state.sessions.filter(
      (s) => new Date(s.startedAt).toDateString() === d.toDateString(),
    );
  return (
    heading(
      "YOUR TRAINING, IN MOTION",
      greeting(state.profile),
      "Small steps. Stronger every session.",
      `<div class="home-actions"><a class="primary" href="${active.length ? "#session/" + encodeURIComponent(active[0].sessionID) : "#workouts"}">${active.length ? "Resume workout" : "＋ Start workout"}</a><a class="secondary" href="#muscles">Muscle analytics</a><a class="secondary" href="#friends">Friends</a></div>`,
    ) +
    `<div class="dashboard-grid"><section class="card"><div class="section-head"><div><p class="eyebrow">BUILD YOUR CONSISTENCY</p><h2>Your week at a glance</h2></div><span class="muted">${days[0].toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${days[6].toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span></div><div class="week">${days
      .map((d, i) => {
        const sessions = daySessions(d);
        const done = sessions.filter(completedWorkout).length;
        return `<div class="day ${d.toDateString() === today.toDateString() ? "today" : ""} ${routine && routineSchedule(routine)[(d.getDay() + 6) % 7].mode === "rest" ? "rest-day" : ""}"><span>${esc(d.toLocaleDateString(undefined, { weekday: "short" }))}</span><strong>${d.getDate()}</strong><span class="day-status ${done ? "done" : ""}">${done ? '<span aria-label="Workout completed">✓</span>' : sessions.some((s) => !s.endedAt) ? "◷" : "·"}</span></div>`;
      })
      .join(
        "",
      )}</div><p class="legend"><span class="legend-dot"></span> Completed workout <span class="muted">◷ In progress · Purple: scheduled rest</span></p></section>
    <section class="card volume-card"><div class="section-head"><div><p class="eyebrow">BALANCE YOUR TRAINING</p><h2>Recent muscle volume</h2><p class="fine-print">Last 7 days</p></div></div>${volume.length ? `<div class="volume-list">${volume.map((v) => `<div><div class="row between"><strong>${esc(v.muscle)}</strong><span>${number(v.total)} sets</span></div><div class="volume-bar"><span style="width:${(v.primary / volume[0].total) * 100}%"></span><i style="width:${(v.secondary / volume[0].total) * 100}%"></i></div><small>Primary ${number(v.primary)} · Secondary ${number(v.secondary)}</small></div>`).join("")}</div><p class="legend"><span class="legend-dot blue"></span> Primary <span class="legend-dot"></span> Secondary (½ set)</p>` : empty("Your effort will show here", "Log sets to see your muscle balance.")}</section>
    <section class="card recent-card"><div class="section-head"><div><p class="eyebrow">THE WORK YOU PUT IN</p><h2>Recent workouts</h2></div><a href="#history">View history</a></div>${active.map((s) => `<a class="workout-row" href="#session/${encodeURIComponent(s.sessionID)}"><span class="workout-icon">◷</span><div><h3>${esc(s.templateName)}</h3><p>In progress · ${date(s.startedAt)}</p></div><span class="badge">Resume</span></a>`).join("")}${
      completed.length
        ? completed
            .slice(0, 5)
            .map(
              (s) =>
                `<a class="workout-row" href="#history/${encodeURIComponent(s.sessionID)}"><span class="workout-icon">✓</span><div><h3>${esc(s.templateName)}</h3><p>${date(s.startedAt)} · ${sessionSets(state, s.sessionID).length} sets</p></div><span class="muted">${Math.max(1, Math.round((new Date(s.endedAt) - new Date(s.startedAt)) / 60000))} min</span></a>`,
            )
            .join("")
        : empty(
            "A fresh start",
            "Finish your first workout to start your history.",
          )
    }</section></div><p class="home-version muted" title="${esc(APP_COMMIT)}">Version ${esc(APP_VERSION)}</p>`
  );
}
