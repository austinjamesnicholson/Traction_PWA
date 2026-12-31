import { workoutTargetResult } from "../workout-timer.js";
import { fromPounds, weightText } from "../display-settings.js";
import { date, esc, empty, heading, number } from "../ui.js";
import { workoutCardData } from "../workout-card-data.js";
import { workoutMuscleMap } from "./workout-muscle-map.js";

const wordmark = '<img class="recap-wordmark" src="./icons/brand-wordmark.svg" alt="Traction" width="100" height="19">';

function trendChart(points, unit) {
  const first = points[0];
  const last = points.at(-1);
  const values = points.map((point) => point.estimate);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const padding = Math.max((high - low) * 0.15, high * 0.02);
  const coordinates = points.map(({ timestamp, estimate }) => {
    const x = 9 + 302 * (timestamp - first.timestamp) / (last.timestamp - first.timestamp);
    const y = 116 - 108 * (estimate - low + padding) / (high - low + 2 * padding);
    return [x.toFixed(2), y.toFixed(2)];
  });
  const line = coordinates.map((point) => point.join(",")).join(" ");
  const label = points.map(({ estimate, timestamp }) =>
    `${date(timestamp)}, ${number(fromPounds(estimate, unit))} ${unit}`).join("; ");
  return `<svg class="recap-trend-chart" viewBox="0 0 320 125" role="img" aria-label="${esc(label)}">
    <path class="recap-chart-axis" d="M9 8V116H311"/>
    <polygon points="9,116 ${line} 311,116"/>
    <polyline points="${line}"/>
    ${coordinates.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5"/>`).join("")}
  </svg>
  <div class="recap-chart-dates"><span>${date(first.timestamp)}</span><span>${date(last.timestamp)}</span></div>`;
}

export function workoutTrendCard(trend, unit) {
  if (!trend) return '<h3>Strength progress</h3><p class="muted">This workout has no sets that can estimate a one-rep max.</p>';
  const { current, points } = trend;
  const first = points[0];
  const hasHistory = points.length > 1;
  const change = Math.round(100 * (current.estimate / first.estimate - 1));
  const load = (point) => number(fromPounds(point.estimate, unit));
  return `<h3>${esc(current.set.exerciseName)}</h3>
    <p class="recap-big recap-strength">${hasHistory ? `${change > 0 ? "+" : ""}${change}%` : `${load(current)} <small>${unit}</small>`}</p>
    <p class="muted">Estimated one-rep max${hasHistory ? " · Last 30 days" : ""}</p>
    ${hasHistory ? `${trendChart(points, unit)}<p class="recap-range"><strong>${load(first)} → ${load(current)} ${unit}</strong></p>` :
      '<p class="fine-print">No earlier comparable sets in the last 30 days.</p>'}
    <p class="muted">Best set ${weightText(current.set, { weightUnit: unit })} ${unit} × ${current.set.reps}</p>`;
}

export function workoutRecapCards(session, data) {
  const { trends, unit } = data;
  const targetResult = workoutTargetResult(session);
  return `<div class="workout-recap-cards">
    <article class="workout-recap-card">
      ${wordmark}
      <h3>${esc(session.templateName)}</h3>
      <p class="muted">${date(session.startedAt)}</p>
      <p class="recap-big">${number(data.volume)} <small>${unit}</small></p>
      <p class="muted">Total volume</p>
      <dl class="recap-metrics">
        <div><dt>Duration</dt><dd>${data.minutes == null ? "—" : data.minutes === 0 ? "&lt;1 min" : `${number(data.minutes)} min`}</dd></div>
        <div><dt>Saved sets</dt><dd>${number(data.setCount)}</dd></div>
        <div><dt><abbr title="Personal records in estimated one-rep max">PRs</abbr></dt><dd>${number(data.recordCount)}</dd></div>
      </dl>
      ${targetResult ? `<p class="muted">${esc(targetResult)}</p>` : ""}
      <h4>Muscles worked</h4>
      ${workoutMuscleMap(data.muscleSets, data.unmapped)}
    </article>
    <article class="workout-recap-card">
      ${wordmark}
      ${trends.length > 1 ? `<label>Exercise<select id="recap-trend-exercise">${trends.map(({ current }, index) =>
        `<option value="${index}">${esc(current.set.exerciseName)}</option>`).join("")}</select></label>` : ""}
      <div id="recap-trend" aria-live="polite">${workoutTrendCard(trends[0], unit)}</div>
    </article>
  </div>`;
}

export function workoutRecapPage(ctx, id) {
  const session = ctx.store.state.sessions.find((entry) => entry.sessionID === id);
  if (!session?.endedAt || session.cancelledAt) return empty("Workout recap unavailable");
  const data = workoutCardData(ctx.store.state, session, ctx.exercises);
  return heading("WORKOUT COMPLETE", "Workout cards", session.templateName,
    `<div class="actions"><a class="secondary" href="#history/${encodeURIComponent(id)}">View workout details</a><a class="primary" href="#dashboard">Done</a></div>`)
    + workoutRecapCards(session, data);
}

export function bindWorkoutRecapCards(ctx, id) {
  const picker = document.querySelector("#recap-trend-exercise");
  if (!picker) return;
  const session = ctx.store.state.sessions.find((entry) => entry.sessionID === id);
  if (!session?.endedAt || session.cancelledAt) return;
  const data = workoutCardData(ctx.store.state, session, ctx.exercises);
  picker.onchange = () => {
    document.querySelector("#recap-trend").innerHTML = workoutTrendCard(data.trends[picker.value], data.unit);
  };
}
