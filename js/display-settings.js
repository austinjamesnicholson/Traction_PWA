const KG_PER_LB = 0.45359237;
// Journal weights and AI targets stay in pounds; convert only at the UI boundary.
export const weightUnit = (profile) =>
  profile?.weightUnit === "kg" ? "kg" : "lb";
export function fromPounds(value, unit = "lb") {
  return value === "" || value == null
    ? ""
    : Number(value) * (unit === "kg" ? KG_PER_LB : 1);
}
export function toPounds(value, unit = "lb") {
  return value === "" || value == null
    ? ""
    : Number(value) / (unit === "kg" ? KG_PER_LB : 1);
}
export const setPounds = (row) => toPounds(row.weight, row.weightUnit || "lb");
export function weightText(row, profile = {}) {
  const value = fromPounds(setPounds(row), weightUnit(profile));
  return value === ""
    ? ""
    : new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(
        value,
      );
}
export const inputWeight = (value, unit = "lb") =>
  value === "" || value == null
    ? ""
    : Number(fromPounds(value, unit).toFixed(4));
export function readWeight(value, originalPounds, unit = "lb") {
  // Editing a note or name must not round an unchanged historical measurement.
  return String(value) === String(inputWeight(originalPounds, unit))
    ? originalPounds
    : toPounds(value, unit);
}
export const DEFAULT_CHART_OPTIONS = Object.freeze({
  lines: true,
  planes: false,
  dateLines: true,
  datePlanes: false,
  projections: false,
  touchRotate: true,
  colorblind: false,
  dateColors: false,
});
export const chartOptions = (profile) => ({
  ...DEFAULT_CHART_OPTIONS,
  ...profile?.chartOptions,
});
export function validateDisplaySettings(profile) {
  if (
    profile.weightUnit !== undefined &&
    !["lb", "kg"].includes(profile.weightUnit)
  )
    throw Error("Choose pounds or kilograms.");
  const p = profile.chartOptions;
  if (
    p !== undefined &&
    (!p ||
      typeof p !== "object" ||
      Array.isArray(p) ||
      Object.keys(p).some(
        (k) =>
          !Object.hasOwn(DEFAULT_CHART_OPTIONS, k) || typeof p[k] !== "boolean",
      ))
  )
    throw Error("Invalid interactive chart settings.");
}
