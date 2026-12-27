import { summarizeMuscles, muscleFatigueHistory } from "../analytics/muscle-analytics.js";
import { DAY, MUSCLE_CONFIG } from "../analytics/muscle-config.js";
import { heading, esc, date, empty } from "../ui.js";
import { workoutMuscleMap } from "./workout-muscle-map.js";

const metrics = {
  direct: { label: "Direct sets", unit: "sets", value: row => row.exposure.directSets },
  fractional: { label: "Fractional sets", unit: "sets", value: row => row.exposure.fractionalSets },
  hse: { label: "Hard set equivalents", unit: "HSE", value: row => row.exposure.totalHSE },
  fatigue: { label: "Estimated remaining fatigue", unit: "units", value: row => row.recovery.remainingFatigue },
  last: { label: "Time since last training", unit: "hr", value: row => row.recovery.hoursSinceLastTraining },
};
const periods = [
  ["1", "Last 24 hours"], ["7", "Last 7 days"], ["14", "Last 14 days"],
  ["28", "Last 28 days"], ["custom", "Custom dates"],
];
const profiles = [
  ["uniform", "Uniform (18 hours)"], ["differentiated", "By muscle (experimental)"],
];
const option = (value, label, selected) =>
  `<option value="${esc(value)}" ${value === selected ? "selected" : ""}>${esc(label)}</option>`;
const decimal = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
function amount(value) {
  if (value == null || !Number.isFinite(value)) return "&mdash;";
  return value > 0 && value < 0.01 ? "&lt;0.01" : decimal.format(value);
}
const percent = value => value == null ? "No working sets" : `${Math.round(value * 100)}% usable effort`;
function localDate(at) {
  const value = new Date(at);
  return [value.getFullYear(), value.getMonth() + 1, value.getDate()]
    .map((part, index) => String(part).padStart(index ? 2 : 4, "0")).join("-");
}

function viewState(ctx, at) {
  return ctx.muscleAnalyticsView ||= {
    period: "7", metric: "hse", profile: "uniform", detail: "",
    start: localDate(at - 7 * DAY), end: localDate(at),
  };
}

function localMidnight(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value || "")) return null;
  const result = new Date(value + "T00:00:00");
  return Number.isFinite(+result) && localDate(+result) === value ? result : null;
}

function analyticsOptions(view, at) {
  const options = { at, profile: view.profile };
  if (view.period !== "custom") return { ...options, windowDays: Number(view.period) };
  const start = localMidnight(view.start);
  const end = localMidnight(view.end);
  if (!start || !end || +end < +start) throw Error("Choose a valid start and end date.");
  end.setDate(end.getDate() + 1);
  const exposureEnd = Math.min(at, +end - 1);
  if (+start > exposureEnd) throw Error("Choose dates up to today.");
  return { ...options, exposureStart: +start, exposureEnd };
}

function incompleteFor(row, metric) {
  if (metric === "hse") return row.exposure.isIncomplete;
  if (metric === "fatigue") return row.recovery.isIncomplete;
  if (metric === "last") return row.recovery.missingTimestampCount > 0;
  return row.exposure.invalidSetCount + row.exposure.missingTimestampCount > 0;
}

function muscleRows(summary, view) {
  const metric = metrics[view.metric];
  const rows = [...summary.muscles].sort((a, b) =>
    (metric.value(b) ?? -1) - (metric.value(a) ?? -1) || a.muscle.localeCompare(b.muscle));
  const maximum = Math.max(0, ...rows.map(row => view.metric === "hse"
    ? row.exposure.workingFractionalSets : metric.value(row) ?? 0)) || 1;
  return `<div class="muscle-overview-list">${rows.map(row => {
    const value = metric.value(row);
    const exposure = row.exposure;
    const recovery = row.recovery;
    const incomplete = incompleteFor(row, view.metric);
    return `<div class="muscle-overview-row">
      <div class="row between"><strong>${esc(row.muscle)}</strong><strong>${amount(value)}${value == null ? "" : ` <small>${metric.unit}</small>`}</strong></div>
      <div class="volume-bar" aria-hidden="true">${view.metric === "hse" ? `
        <i style="width:${(value ?? 0) / maximum * 100}%"></i>
        <span style="width:${Math.max(0, exposure.ratedFractionalSets - (value ?? 0)) / maximum * 100}%"></span>
        <b class="muscle-hse-unknown" style="width:${Math.max(0, exposure.workingFractionalSets - exposure.ratedFractionalSets) / maximum * 100}%"></b>`
        : `<i style="width:${value == null ? 0 : value / maximum * 100}%"></i>`}</div>
      <div class="muscle-row-meta"><span>${view.metric === "hse" ? `${amount(exposure.workingFractionalSets)} fractional working sets &middot; ${percent(exposure.effortCoverage)}`
        : view.metric === "fatigue" ? `${recovery.halfLifeHours}h modeled half-life${recovery.estimatedTimestampCount ? " · entry-time estimates" : ""}`
        : `${amount(exposure.directSets)} direct / ${amount(exposure.indirectSets)} indirect`}</span>
        ${incomplete ? '<span class="muscle-incomplete-text">Partial data</span>' : ""}</div>
    </div>`;
  }).join("")}</div>`;
}

function anatomy(summary, view) {
  const metric = metrics[view.metric];
  const values = new Map();
  const incomplete = new Set();
  for (const row of summary.muscles) {
    const value = metric.value(row);
    if (value != null) values.set(row.muscleId, value);
    if (incompleteFor(row, view.metric) || value == null) incomplete.add(row.muscleId);
  }
  return workoutMuscleMap(values, 0, {
    metric: metric.label, unit: metric.unit, incomplete,
  });
}

function fatigueChart(points, muscle) {
  const known = points.filter(point => point.value != null);
  if (!known.length) return empty("Insufficient comparable data", "Record working sets with current effort ratings and valid timestamps.");
  const maximum = Math.max(0, ...known.map(point => point.value));
  const scale = maximum || 1;
  let path = "", connected = false;
  for (const [index, point] of points.entries()) {
    if (point.value == null) { connected = false; continue; }
    const x = 32 + 280 * index / Math.max(1, points.length - 1);
    const y = 114 - 100 * point.value / scale;
    path += `${connected ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)} `;
    connected = true;
  }
  const last = points.at(-1);
  return `<div class="muscle-history-chart">
    <svg viewBox="0 0 320 128" role="img" aria-label="${esc(muscle)} estimated fatigue history, peak ${decimal.format(maximum)} model units">
      <path class="recap-chart-axis" d="M32 14V114H312"/>
      <text x="29" y="15" text-anchor="end">${esc(decimal.format(maximum))}</text>
      <text x="29" y="114" text-anchor="end">0</text>
      <path class="muscle-history-line" d="${path}"/>
      ${known.length === 1 ? `<circle class="muscle-history-point" cx="${32 + 280 * points.indexOf(known[0]) / Math.max(1, points.length - 1)}" cy="${114 - 100 * known[0].value / scale}" r="3"/>` : ""}
    </svg>
    <div class="row between muted"><small>${date(points[0].at)}</small><small>${date(last.at)}</small></div>
    <div class="row between"><span>Chart peak <strong>${amount(maximum)}</strong></span><span>End <strong>${amount(last.value)}</strong></span></div>
    <p class="fine-print">Model units. Preceding training history is included.${points.some(point => point.isIncomplete) ? " Some points contain only known contributions." : ""}</p>
  </div>`;
}

function detailCard(ctx, summary, view, options) {
  const metric = metrics[view.metric];
  const row = summary.muscles.find(entry => entry.muscleId === view.detail) ||
    [...summary.muscles].sort((a, b) =>
      (metric.value(b) ?? -1) - (metric.value(a) ?? -1) ||
      (b.recovery.lastTrainedTimestamp ?? -1) - (a.recovery.lastTrainedTimestamp ?? -1))[0];
  if (!row) return "";
  view.detail = row.muscleId;
  const { exposure, recovery } = row;
  const quality = [
    [exposure.missingEffortCount, "missing effort"],
    [exposure.legacyEffortCount, "legacy effort"],
    [exposure.flaggedSetCount, "flagged working sets"],
    [exposure.warmUpCount, "warm-ups excluded from HSE"],
    [exposure.dropSetCount, "drop sets tracked separately"],
    [exposure.unknownTypeCount, "unknown set type"],
    [exposure.invalidSetCount, "invalid sets"],
    [exposure.missingTimestampCount, "sets missing timing"],
    [exposure.estimatedTimestampCount, "sets using entry times"],
    [exposure.lowRepWorkingSetCount, "single-rep working sets"],
  ].filter(([count]) => count);
  const points = muscleFatigueHistory(ctx.store.state.sets, ctx.exercises, row.muscleId, options);
  return `<section class="card muscle-detail-card">
    <div class="section-head"><h2>Muscle details</h2><label>Muscle
      <select id="muscle-detail">${summary.muscles.map(entry => option(entry.muscleId, entry.muscle, row.muscleId)).join("")}</select>
    </label></div>
    <dl class="muscle-detail-grid">
      <div><dt>Direct HSE</dt><dd>${amount(exposure.totalHSE == null ? null : exposure.directHSE)}</dd></div>
      <div><dt>Indirect HSE</dt><dd>${amount(exposure.totalHSE == null ? null : exposure.indirectHSE)}</dd></div>
      <div><dt>Fractional sets</dt><dd>${amount(exposure.fractionalSets)}</dd></div>
      <div><dt>Working-set effort coverage</dt><dd>${percent(exposure.effortCoverage)}</dd></div>
      <div><dt>Initial fatigue in period</dt><dd>${amount(exposure.initialFatigue)} units</dd></div>
      <div><dt>Remaining fatigue now</dt><dd>${amount(recovery.remainingFatigue)} units</dd></div>
      <div><dt>Last trained</dt><dd>${recovery.lastTrainedTimestamp == null ? "&mdash;" : date(recovery.lastTrainedTimestamp)}</dd></div>
      <div><dt>Recovery timing</dt><dd>${recovery.estimatedTimestampCount ? `${recovery.estimatedTimestampCount} entry-time estimates` : recovery.knownContributionCount ? "Recorded completions" : "No eligible timed sets"}</dd></div>
    </dl>
    ${quality.length ? `<p class="fine-print">Period data: ${quality.map(([count,label]) => `${count} ${esc(label)}`).join(" &middot; ")}</p>` : ""}
    ${recovery.isIncomplete ? `<p class="fine-print">Recovery estimate has ${recovery.unknownContributionCount} unknown or excluded contributions.</p>` : ""}
    <h3>Estimated fatigue history</h3>
    ${fatigueChart(points, row.muscle)}
  </section>`;
}

function results(ctx, at = Date.now()) {
  const view = viewState(ctx, at);
  try {
    const options = analyticsOptions(view, at);
    const summary = summarizeMuscles(ctx.store.state.sets, ctx.exercises, options);
    if (!summary.muscles.length)
      return `<section class="card">${empty("Your training will appear here", "Save workout sets to see muscle exposure and estimated fatigue.")}${summary.dataQuality.unmappedExposureSetCount ? '<p class="fine-print">Some saved sets have no recognized muscle targets.</p>' : ""}</section>`;
    const { dataQuality } = summary;
    const metric = metrics[view.metric];
    const warnings = [];
    if (dataQuality.unmappedExposureSetCount || dataQuality.unmappedRecoverySetCount)
      warnings.push("Some saved sets have no recognized muscle targets.");
    if (dataQuality.invalidTimestampCount) warnings.push("Some sets have unavailable timing.");
    if (dataQuality.afterEvaluationCount) warnings.push("Sets dated after the current time are excluded.");
    return `<div class="muscle-analytics-grid">
      <section class="card">
        <div class="section-head"><div><h2>${metric.label}</h2><p class="fine-print">${view.metric === "fatigue" || view.metric === "last" ? "As of now" : `${date(summary.exposureStart)} – ${date(summary.exposureEnd)}`}</p></div></div>
        ${warnings.length ? `<p class="fine-print">${esc(warnings.join(" "))}</p>` : ""}
        ${muscleRows(summary, view)}
        ${view.metric === "hse" ? '<p class="muscle-hse-legend fine-print"><span><i></i> HSE</span><span><i></i> Other rated exposure</span><span><i></i> Unknown contribution</span></p>' : ""}
      </section>
      <section class="card muscle-anatomy-card"><h2>Muscle map</h2>${anatomy(summary, view)}<p class="fine-print">Anatomy colors show relative magnitudes for the selected metric. The list includes all recorded muscle classifications.</p></section>
      ${detailCard(ctx, summary, view, options)}
    </div>`;
  } catch (error) {
    return `<section class="card">${empty("Choose a valid analytics period", error.message)}</section>`;
  }
}

export function muscleAnalyticsPage(ctx) {
  const view = viewState(ctx, Date.now());
  return heading("TRAINING ANALYTICS", "Muscle analytics",
    "Explore your training exposure and estimated recovery demand.",
    '<a class="secondary" href="#dashboard">Back to Home</a>') +
    `<section class="card">
      <div class="muscle-analytics-filters">
        <label>Metric<select id="muscle-metric">${Object.entries(metrics).map(([key,metric]) => option(key, metric.label, view.metric)).join("")}</select></label>
        <label>Period<select id="muscle-period">${periods.map(([key,label]) => option(key, label, view.period)).join("")}</select></label>
        <label>Recovery profile<select id="muscle-profile">${profiles.map(([key,label]) => option(key, label, view.profile)).join("")}</select></label>
        <div id="muscle-custom-dates" class="muscle-custom-dates" ${view.period === "custom" ? "" : "hidden"}>
          <label>Start<input id="muscle-start" type="date" value="${esc(view.start)}"></label>
          <label>End<input id="muscle-end" type="date" value="${esc(view.end)}"></label>
        </div>
      </div>
      <p class="fine-print">Current fatigue uses up to ${MUSCLE_CONFIG.fatigueLookbackDays} days of training and updates with elapsed time. The selected period controls exposure totals and the history chart.</p>
    </section>
    <div id="muscle-results">${results(ctx)}</div>
    <details class="card"><summary>About HSE and estimated fatigue</summary>
      <p>Hard set equivalents (HSE) weight saved working sets by your recorded effort and the muscle's involvement. Training exposure stays in the selected period at its full calculated value.</p>
      <p>Estimated remaining fatigue uses an experimental mathematical model. Each working set adds modeled load that declines over time. A half-life is the time for that modeled contribution to fall by half. Values are arbitrary model units and cannot determine physiological recovery or readiness to train.</p>
      <p>Primary muscle involvement counts as 1 and secondary as 0.5. Current effort ratings use these starting assumptions.</p>
      <dl class="muscle-effort-grid">${Object.keys(MUSCLE_CONFIG.effortHSE).map(level => `<div><dt>Effort ${level}</dt><dd>HSE ${amount(MUSCLE_CONFIG.effortHSE[level])} / Fatigue ${amount(MUSCLE_CONFIG.effortFatigue[level])}</dd></div>`).join("")}</dl>
      <p>Working-set effort coverage measures the fraction of working-set exposure with usable current effort ratings, weighted by muscle involvement. Legacy or missing effort, unknown set types, flagged sets, and drop sets are identified separately. Conventional set counts include saved warm-ups and drop sets.</p>
      <p>Experimental model version ${esc(MUSCLE_CONFIG.version)}.</p>
    </details>`;
}

export function refreshMuscleAnalytics(ctx) {
  const container = document.querySelector("#muscle-results");
  if (!container) return;
  const detailFocused = document.activeElement?.id === "muscle-detail";
  container.innerHTML = results(ctx);
  const detail = container.querySelector("#muscle-detail");
  if (detail) {
    detail.onchange = () => {
      ctx.muscleAnalyticsView.detail = detail.value;
      refreshMuscleAnalytics(ctx);
    };
    if (detailFocused) detail.focus({ preventScroll: true });
  }
}

export function bindMuscleAnalytics(ctx) {
  const view = ctx.muscleAnalyticsView;
  for (const key of ["metric", "period", "profile", "start", "end"]) {
    const control = document.querySelector("#muscle-" + key);
    control.onchange = () => {
      view[key] = control.value;
      document.querySelector("#muscle-custom-dates").hidden = view.period !== "custom";
      refreshMuscleAnalytics(ctx);
    };
  }
  // The initial render already has the values; bind the detail selector without a second compute.
  const detail = document.querySelector("#muscle-detail");
  if (detail) detail.onchange = () => {
    view.detail = detail.value;
    refreshMuscleAnalytics(ctx);
  };
}
