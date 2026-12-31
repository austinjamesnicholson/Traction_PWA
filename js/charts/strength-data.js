import { convertWeight } from "../analytics/index.js";
import { EFFORT_MODEL } from "../set-metadata.js";
import { effortLabel } from "../training-context.js";

export const VIEWS = Object.freeze({
  "3d": "3D view",
  "weight-reps": "Weight vs. reps",
  "date-weight": "Date vs. weight",
});
export const EFFORT_COLORS = [
  "#60a5fa",
  "#22b8b0",
  "#85b84b",
  "#e4a52f",
  "#ec688b",
];
export const SESSION_PALETTE = ["#71a5ff","#4bd4c1","#f3ac68","#bb9cff","#ef84a7","#d2d66b"];
export const sessionColor = (number) => SESSION_PALETTE[number - 1] || `hsl(${Math.round(number * 137.508) % 360} 72% 67%)`;
export const UNKNOWN_COLOR = "#8898ad";
export function localDay(value) {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function initialStrengthState(points) {
  return {
    view: "3d",
    yaw: -0.55,
    pitch: 0.42,
    touchRotate: true,
    colorblind: false,
    dateColors: false,
    lines: true,
    planes: false,
    dateLines: true,
    datePlanes: false,
    projections: false,
    working: true,
    warmUp: false,
    dropSet: false,
    unknown:
      points.some((p) => p.setType === "unknown") &&
      !points.some((p) => p.setType === "working"),
    from: "",
    to: "",
    unit: "lb",
    selected: null,
  };
}
// Pure preparation: no saved set is changed, and old ratings are not relabelled.
export function strengthData(sets, unit = "lb") {
  const order = [...sets]
    .map((row, index) => ({ row, index }))
    .sort(
      (a, b) =>
        (Date.parse(a.row.timestamp) || 0) -
          (Date.parse(b.row.timestamp) || 0) ||
        (a.row.entryOrder ?? a.index) - (b.row.entryOrder ?? b.index),
    );
  const counters = new Map(),
    sessions = new Map();
  return order.flatMap(({ row, index }) => {
    const group = `${row.sessionID}|${row.exerciseID || row.exerciseName}`;
    const number = (counters.get(group) || 0) + 1;
    counters.set(group, number);
    if (!sessions.has(row.sessionID))
      sessions.set(row.sessionID, sessions.size + 1);
    const timestamp = Number.isFinite(Date.parse(row.completedAt))
      ? row.completedAt
      : row.timestamp;
    const numeric = (value) =>
      ["number", "string"].includes(typeof value) && String(value).trim() !== ""
        ? Number(value)
        : NaN;
    const date = Date.parse(timestamp),
      reps = numeric(row.reps),
      weight = convertWeight(numeric(row.weight), row.weightUnit || "lb", unit);
    if (
      !Number.isFinite(date) ||
      weight == null ||
      weight < 0 ||
      !Number.isInteger(reps) ||
      reps < 1
    )
      return [];
    const effort =
      row.effortModel === EFFORT_MODEL &&
      row.effortScale === 5 &&
      Number.isInteger(row.effort) &&
      row.effort >= 1 &&
      row.effort <= 5
        ? row.effort
        : null;
    return [
      {
        key: String(index),
        setID: row.setID,
        sessionID: row.sessionID,
        sessionNumber: sessions.get(row.sessionID),
        setNumber: row.setNumber || number,
        setType: ["working", "warmUp", "dropSet"].includes(row.setType)
          ? row.setType
          : "unknown",
        date,
        day: localDay(date),
        timestamp,
        completionRecorded: timestamp === row.completedAt,
        weight,
        unit,
        reps,
        effort,
        effortDescription: effortLabel(row),
        color: effort ? EFFORT_COLORS[effort - 1] : UNKNOWN_COLOR,
        notes: row.notes || "",
      },
    ];
  });
}
export function visibleStrengthPoints(points, state) {
  return points.filter(
    (p) =>
      state[p.setType] &&
      (!state.from || p.day >= state.from) &&
      (!state.to || p.day <= state.to),
  );
}
function range(values, zero = false) {
  if (!values.length) return [0, 1];
  let min = Infinity,
    max = -Infinity;
  for (const v of values) {
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  if (zero) min = 0;
  if (min === max) {
    const padding = Math.max(1, Math.abs(min) * 0.08);
    return zero ? [0, max + padding] : [min - padding, max + padding];
  }
  const padding = (max - min) * 0.08;
  return [zero ? 0 : min - padding, max + padding];
}
export function strengthDomains(points) {
  const dates = points.map((p) => p.date);
  let date = range(dates);
  // A single session still has a readable time axis, not a divide-by-zero.
  if (dates.length && date[1] - date[0] < 86400000) {
    const center = (date[0] + date[1]) / 2;
    date = [center - 43200000, center + 43200000];
  }
  const weight = range(points.map((p) => p.weight)),
    reps = range(points.map((p) => p.reps));
  weight[0] = Math.max(0, weight[0]);
  reps[0] = Math.max(0, reps[0]);
  return { date, weight, reps };
}
export const normalize = (value, domain) =>
  (value - domain[0]) / (domain[1] - domain[0]);
export function project3D(x, y, z, { yaw, pitch }, width, height) {
  const wx = (x - 0.5) * 2,
    wy = (y - 0.5) * 1.25,
    wz = (z - 0.5) * 1.6;
  const horizontal = Math.cos(yaw) * wx - Math.sin(yaw) * wy;
  const depth = Math.sin(yaw) * wx + Math.cos(yaw) * wy;
  // Fit both dimensions; a wide desktop chart should use its available width.
  const scaleX = (width - 130) / 3.1,
    scaleY = (height - 100) / 2.6;
  return {
    x: width / 2 + horizontal * scaleX,
    y: height / 2 + (Math.sin(pitch) * depth - Math.cos(pitch) * wz) * scaleY,
    depth: Math.cos(pitch) * depth + Math.sin(pitch) * wz,
  };
}
export function projectStrength(points, state, width = 720, height = 420) {
  const domains = strengthDomains(points);
  return {
    domains,
    points: points.map((p) => {
      const x = normalize(p.date, domains.date),
        y = normalize(p.weight, domains.weight),
        z = normalize(p.reps, domains.reps);
      let position;
      if (state.view === "3d")
        position = project3D(x, y, z, state, width, height);
      else {
        const horizontal = state.view === "weight-reps" ? y : x,
          vertical = state.view === "date-weight" ? y : z;
        position = {
          x: 62 + horizontal * (width - 90),
          y: height - 58 - vertical * (height - 90),
          depth: 0,
        };
      }
      return { ...p, ...position };
    }),
  };
}
export function nearbyPoints(points, x, y, radius = 16) {
  return points
    .map((p) => ({ ...p, distance: Math.hypot(p.x - x, p.y - y) }))
    .filter((p) => p.distance <= radius)
    .sort(
      (a, b) =>
        a.distance - b.distance || a.date - b.date || a.setNumber - b.setNumber,
    );
}
