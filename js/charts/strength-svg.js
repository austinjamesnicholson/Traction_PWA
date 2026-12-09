import { esc } from "../ui.js";
import {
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
function axes2D(domains, state, width, height) {
  const xd = state.view === "weight-reps" ? domains.weight : domains.date,
    yd = state.view === "date-weight" ? domains.weight : domains.reps;
  const x = (v) => 62 + normalize(v, xd) * (width - 90),
    y = (v) => height - 58 - normalize(v, yd) * (height - 90);
  const dateAxis = state.view !== "weight-reps";
  return (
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
  const planes = state.planes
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
        .sort((a, b) => a.depth - b.depth)
        .map((p) => p.svg)
        .join("")
    : "";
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
  return planes + isoLines + projections + axesSVG;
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
      : axes2D(projected.domains, state, width, height);
  const circles = [...projected.points]
    .sort((a, b) => a.depth - b.depth)
    .map(
      (p) =>
        `<g class="strength-point ${state.selected === p.key ? "is-selected" : ""}" data-point="${p.key}" role="button" tabindex="0" aria-label="${esc(pointDescription(p))}" aria-pressed="${state.selected === p.key}"><circle class="strength-hit" cx="${n(p.x)}" cy="${n(p.y)}" r="13"/><circle class="strength-dot" cx="${n(p.x)}" cy="${n(p.y)}" r="${state.selected === p.key ? 7 : 5}" fill="${p.color}"/><title>${esc(pointDescription(p))}</title></g>`,
    )
    .join("");
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" class="strength-svg" viewBox="0 0 ${width} ${height}" style="aspect-ratio:${width}/${height}" role="group" tabindex="0" aria-label="Strength History: ${VIEWS[state.view]}. ${state.view === "3d" ? "Arrow keys rotate the chart. " : ""}Select a point or use the set picker below.">${guides}${circles}</svg>`,
    projected: projected.points,
  };
}
