import { esc } from "../ui.js";
import {
  sessionColor,
  normalize,
  project3D,
  projectStrength,
  VIEWS,
} from "./strength-data.js";
const n = (v) => Number(v.toFixed(2));
const numberFormatter = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 1,
});
const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});
const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "short",
  timeStyle: "short",
});
const labelNumber = (v) => numberFormatter.format(v);
export function effortSymbol(effort, color, x, y, size = 5, symbols = false) {
  const common = `class="strength-dot" fill="${color}"`;
  if (!symbols) return `<circle ${common} cx="${n(x)}" cy="${n(y)}" r="${size}"/>`;
  if (effort === 2) return `<rect ${common} x="${n(x-size)}" y="${n(y-size)}" width="${size*2}" height="${size*2}"/>`;
  if (effort === 3) return `<path ${common} d="M${n(x)} ${n(y-size-1)}L${n(x+size+1)} ${n(y+size)}H${n(x-size-1)}Z"/>`;
  if (effort === 4) return `<path ${common} d="M${n(x)} ${n(y-size-1)}L${n(x+size+1)} ${n(y)}L${n(x)} ${n(y+size+1)}L${n(x-size-1)} ${n(y)}Z"/>`;
  if (effort === 5) {
    const a = size / 2, b = size + 1;
    return `<path ${common} d="M${n(x-a)} ${n(y-b)}h${n(a*2)}v${n(b-a)}h${n(b-a)}v${n(a*2)}h-${n(b-a)}v${n(b-a)}h-${n(a*2)}v-${n(b-a)}h-${n(b-a)}v-${n(a*2)}h${n(b-a)}Z"/>`;
  }
  return `<circle class="strength-dot ${effort === 1 ? "" : "strength-unknown-symbol"}" fill="${effort === 1 ? color : "none"}" cx="${n(x)}" cy="${n(y)}" r="${size}"/>`;
}
export const shortDate = (value) => dateFormatter.format(value);
const text = (x, y, label, anchor = "middle") =>
  `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}">${esc(label)}</text>`;
const line = (a, b, css = "strength-grid") =>
  `<line class="${css}" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}"/>`;
const ticks = (domain, count = 4) =>
  Array.from(
    { length: count + 1 },
    (_, i) => domain[0] + ((domain[1] - domain[0]) * i) / count,
  );
export function pointDescription(p) {
  return `${dateTimeFormatter.format(p.date)} · Session ${p.sessionNumber} · Set ${p.setNumber} · ${labelNumber(p.weight)} ${p.unit} × ${p.reps} reps · ${p.effortDescription}`;
}
export function sessionGuides(points, selected, limit = 16) {
  const sessions = new Map();
  for (const p of points) {
    const existing = sessions.get(p.sessionID);
    if (!existing || p.date < existing.date) sessions.set(p.sessionID, p);
  }
  const all = [...sessions.values()].sort((a, b) => a.date - b.date);
  const chosen = all.length <= limit ? all : Array.from({ length: limit }, (_, i) => all[Math.round(i * (all.length - 1) / (limit - 1))]);
  const selectedSession = points.find((p) => p.key === selected)?.sessionID;
  const active = sessions.get(selectedSession);
  if (active && !chosen.includes(active)) chosen[chosen.length - 1] = active;
  return chosen.sort((a, b) => a.date - b.date).map((p) => ({ ...p, active: p.sessionID === selectedSession }));
}
function sessionGuideLabel(p) {
  return `${shortDate(p.date)} / S${p.sessionNumber}`;
}
function sessionGuideTitle(p) {
  return `<title>${esc(new Date(p.date).toLocaleString() + " / Session " + p.sessionNumber)}</title>`;
}
function axes2D(points, domains, state, width, height) {
  const xd = state.view === "weight-reps" ? domains.weight : domains.date,
    yd = state.view === "date-weight" ? domains.weight : domains.reps;
  const x = (v) => 62 + normalize(v, xd) * (width - 90),
    y = (v) => height - 58 - normalize(v, yd) * (height - 90);
  const dateAxis = state.view !== "weight-reps";
  return (
    (dateAxis && state.dateLines ? sessionGuides(points, state.selected).map((p) =>
      `<g class="strength-date-guide ${p.active ? "is-active" : ""}">${sessionGuideTitle(p)}${line({x: x(p.date), y: 32}, {x: x(p.date), y: height - 58}, "strength-date-line")}</g>`
    ).join("") : "") +
    ticks(yd)
      .map(
        (v) =>
          line({ x: 62, y: y(v) }, { x: width - 28, y: y(v) }) +
          text(52, y(v) + 4, labelNumber(v), "end"),
      )
      .join("") +
    ticks(xd, width < 500 ? 2 : 4)
      .map((v) =>
        text(x(v), height - 35, dateAxis ? shortDate(v) : labelNumber(v)),
      )
      .join("") +
    text(
      width / 2,
      height - 9,
      dateAxis ? "Date" : "Weight (" + state.unit + ")",
    ) +
    text(
      62,
      17,
      state.view === "date-weight" ? "Weight (" + state.unit + ")" : "Reps",
      "start",
    )
  );
}
function guides3D(points, domains, state, width, height) {
  const project = (x, y, z) => project3D(x, y, z, state, width, height);
  const weights = [...new Set(points.map((p) => p.weight))].sort(
    (a, b) => a - b,
  );
  const guides = weights.filter(
    (_, i) => i % Math.max(1, Math.ceil(weights.length / 16)) === 0,
  );
  const dates = sessionGuides(points, state.selected);
  const planeItems = state.planes
    ? guides
        .map((w) => {
          const y = normalize(w, domains.weight),
            corners = [
              [0, y, 0],
              [1, y, 0],
              [1, y, 1],
              [0, y, 1],
            ].map((c) => project(...c));
          return {
            depth: corners.reduce((s, p) => s + p.depth, 0),
            svg: `<polygon class="strength-plane" points="${corners.map((p) => `${n(p.x)},${n(p.y)}`).join(" ")}"/>`,
          };
        })
    : [];
  if (state.datePlanes) for (const p of dates) {
    const x = normalize(p.date, domains.date);
    const corners = [[x, 0, 0], [x, 1, 0], [x, 1, 1], [x, 0, 1]].map((c) => project(...c));
    planeItems.push({
      depth: corners.reduce((sum, c) => sum + c.depth, 0),
      svg: `<g class="strength-date-guide ${p.active ? "is-active" : ""}">${sessionGuideTitle(p)}<polygon class="strength-date-plane" points="${corners.map((c) => `${n(c.x)},${n(c.y)}`).join(" ")}"/></g>`,
    });
  }
  const planes = planeItems.sort((a, b) => a.depth - b.depth).map((p) => p.svg).join("");
  const isoLines = state.lines
    ? guides
        .map((w) => {
          const y = normalize(w, domains.weight);
          return line(project(0, y, 0), project(1, y, 0), "strength-iso");
        })
        .join("")
    : "";
  const projections = state.projections
    ? points
        .map((p) =>
          line(
            project(
              normalize(p.date, domains.date),
              normalize(p.weight, domains.weight),
              normalize(p.reps, domains.reps),
            ),
            project(
              normalize(p.date, domains.date),
              normalize(p.weight, domains.weight),
              0,
            ),
            "strength-projection",
          ),
        )
        .join("")
    : "";
  const dateLines = state.dateLines || state.datePlanes ? dates.map((p, i) => {
    const x = normalize(p.date, domains.date);
    const base = project(x, 0, 0);
    const labelPoint = project(x, 1, 1);
    const showLabel = p.active || i % Math.max(1, Math.ceil(dates.length / (width < 500 ? 3 : 5))) === 0;
    return `<g class="strength-date-guide ${p.active ? "is-active" : ""}">${sessionGuideTitle(p)}${state.dateLines ? line(base, project(x, 1, 0), "strength-date-line") + line(base, project(x, 0, 1), "strength-date-line") : ""}${showLabel ? text(Math.max(55, Math.min(width - 55, labelPoint.x)), Math.max(16, Math.min(height - 16, labelPoint.y - 10)), sessionGuideLabel(p)) : ""}</g>`;
  }).join("") : "";
  const origin = project(0, 0, 0),
    axes = [
      [[1, 0, 0], "X · Date", domains.date, shortDate],
      [
        [0, 1, 0],
        "Y · Weight (" + state.unit + ")",
        domains.weight,
        labelNumber,
      ],
      [[0, 0, 1], "Z · Reps", domains.reps, labelNumber],
    ];
  const axesSVG = axes
    .map(([end, label, domain, format], index) => {
      const endpoint = project(...end);
      return (
        line(origin, endpoint, "strength-axis") +
        text(
          Math.max(62, Math.min(width - 62, endpoint.x)),
          Math.max(
            16,
            Math.min(height - 12, endpoint.y + (index === 2 ? -16 : 34)),
          ),
          label,
        ) +
        [0, 1]
          .map((f) => {
            const c = [0, 0, 0];
            c[index] = f;
            const p = project(...c);
            return text(
              Math.max(
                35,
                Math.min(
                  width - 35,
                  p.x + (index === 2 ? -13 : index === 1 && f === 0 ? 26 : 0),
                ),
              ),
              Math.min(
                height - 12,
                p.y + (index === 2 ? 4 : index === 1 && f === 0 ? 42 : 17),
              ),
              format(domain[f]),
              index === 2 ? "end" : "middle",
            );
          })
          .join("")
      );
    })
    .join("");
  return planes + isoLines + dateLines + projections + axesSVG;
}
export function strengthSVG(points, state, width = 720, height = 420) {
  const projected = projectStrength(points, state, width, height);
  if (!points.length)
    return {
      svg: '<p class="strength-empty" role="status">No sets match these filters. Include another set type or clear the date range.</p>',
      projected: [],
    };
  const guides =
    state.view === "3d"
      ? guides3D(points, projected.domains, state, width, height)
      : axes2D(points, projected.domains, state, width, height);
  const selectedSession = points.find((p) => p.key === state.selected)?.sessionID;
  const circles = [...projected.points]
    .sort((a, b) => a.depth - b.depth)
    .map(
      (p) =>
        `<g class="strength-point ${state.selected === p.key ? "is-selected" : ""} ${p.sessionID === selectedSession ? "same-session" : ""}" data-point="${p.key}" role="button" tabindex="0" aria-label="${esc(pointDescription(p))}" aria-pressed="${state.selected === p.key}"><circle class="strength-hit" cx="${n(p.x)}" cy="${n(p.y)}" r="13"/>${effortSymbol(p.effort, state.dateColors ? sessionColor(p.sessionNumber) : p.color, p.x, p.y, state.selected === p.key ? 7 : 5, state.colorblind)}<title>${esc(pointDescription(p))}</title></g>`,
    )
    .join("");
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" class="strength-svg" viewBox="0 0 ${width} ${height}" style="aspect-ratio:${width}/${height}" role="group" tabindex="0" aria-label="Strength History: ${VIEWS[state.view] || "Date vs. reps"}. ${state.view === "3d" ? "Arrow keys rotate the chart. " : ""}Select a point to inspect its details.">${guides}${circles}</svg>`,
    projected: projected.points,
  };
}
