import { weightUnit, fromPounds, setPounds, chartOptions } from "./display-settings.js";
import { effortSymbol } from "./charts/strength-svg.js";
import { strengthHistory } from "./charts/strength-history.js";
import { esc, date, number } from "./ui.js";
import { ordered } from "./model.js";
const palette = [
  "#71a5ff",
  "#4bd4c1",
  "#f3ac68",
  "#bb9cff",
  "#ef84a7",
  "#d2d66b",
];
export function charts(sets, profile = {}) {
  const history = strengthHistory(sets, { profile });
  const unit = weightUnit(profile);
  const symbols = chartOptions(profile).colorblind;
  sets = sets.map((s) => ({ ...s, weight: fromPounds(setPounds(s), unit) }));
  sets = sets.filter((s) => s.weight > 0 && s.reps > 0);
  if (!sets.length) return history;
  const groups = [
    ...new Set(
      [...sets]
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
        .map((s) => s.sessionID),
    ),
  ].map((id) => ordered(sets.filter((s) => s.sessionID === id)));
  const maxWeight = Math.max(...sets.map((s) => s.weight)) * 1.1;
  const maxReps = Math.max(...sets.map((s) => s.reps)) * 1.1;
  const maxVolume = Math.max(...sets.map((s) => s.weight * s.reps)) * 1.1;
  const maxSet = Math.max(2, ...groups.map((g) => g.length));
  const x = (value, max) => 52 + (value / max) * 470,
    y = (value, max) => 224 - (value / max) * 194;
  function plot(fatigue) {
    const ymax = fatigue ? maxVolume : maxReps,
      xmax = fatigue ? maxSet : maxWeight;
    const grid = Array.from({ length: 5 }, (_, i) => {
      const v = (i * ymax) / 4;
      return `<line x1="52" y1="${y(v, ymax)}" x2="530" y2="${y(v, ymax)}" stroke="#ffffff16"/><text x="44" y="${y(v, ymax) + 4}" text-anchor="end">${number(v)}</text>`;
    }).join("");
    return `<svg class="chart" viewBox="0 0 560 270" role="img" aria-label="${fatigue ? "Fatigue: set number versus weight times reps" : "Weight in " + unit + " versus reps"}">${grid}${Array.from(
      { length: 5 },
      (_, i) => {
        const v = (i * xmax) / 4;
        return `<text x="${x(v, xmax)}" y="245" text-anchor="middle">${number(v)}</text>`;
      },
    ).join(
      "",
    )}<text x="290" y="266" text-anchor="middle">${fatigue ? "Set number" : "Weight (" + unit + ")"}</text><text x="15" y="18">${fatigue ? "Volume (" + unit + " × reps)" : "Reps"}</text>${groups
      .map((g, idx) => {
        const color = palette[idx % palette.length];
        const points = g.map((s, i) => [
          x(fatigue ? i + 1 : s.weight, xmax),
          y(fatigue ? s.weight * s.reps : s.reps, ymax),
        ]);
        return `${fatigue ? `<polyline points="${points.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${color}" stroke-width="2" ${symbols ? `stroke-dasharray="${["none", "7 3", "2 3", "9 3 2 3", "4 3"][idx % 5]}"` : ""}/>` : ""}${g.map((s, i) => `<g>${effortSymbol((idx % 5) + 1, color, points[i][0], points[i][1], 4.5, symbols)}<title>${esc(date(s.timestamp) + " · Set " + (i + 1) + " · " + s.weight + " " + unit + " × " + s.reps + " reps · " + s.notes)}</title></g>`).join("")}`;
      })
      .reverse()
      .join("")}</svg>`;
  }
  const legend = `<div class="chart-legend">${groups.map((g, i) => `<span>${symbols ? `<svg viewBox="0 0 24 24" aria-hidden="true">${effortSymbol((i % 5) + 1, palette[i % palette.length], 12, 12, 6, true)}</svg>S${i + 1} ` : `<i style="background:${palette[i % palette.length]}"></i>`}${date(g[0].timestamp)} · ${esc(g[0].sessionID.slice(0, 4))}</span>`).join("")}</div>`;
  return (
    history +
    `<div class="charts-grid"><section class="card"><h2>Fatigue</h2><p>Weight × reps across sets in each session.</p>${plot(true)}${legend}</section></div>`
  );
}
