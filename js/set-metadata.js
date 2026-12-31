// Raw events are optional. Row-entry timestamps are never relabelled as completion.
export const EFFORT_MODEL = "rir-v1";
export const METADATA_FIELDS = [
  "effortModel",
  "exerciseID",
  "weightUnit",
  "setNumber",
  "setStartedAt",
  "completedAt",
  "recordedAt",
  "restSeconds",
  "restSource",
  "prescribedRestSeconds",
  "qualityFlags",
  "setupKey",
  "resistanceMode",
];
export const REST_LIMITS = Object.freeze({ minimumEstimate: 10, maximum: 900 });
const iso = (v) =>
  typeof v === "string" &&
  /^\d{4}-\d\d-\d\dT/.test(v) &&
  Number.isFinite(Date.parse(v));
export function validateSetMetadata(row) {
  if (
    row.effortModel != null &&
    (row.effortModel !== EFFORT_MODEL || row.effortScale !== 5)
  )
    throw Error("Invalid effort definition.");
  for (const key of ["setStartedAt", "completedAt", "recordedAt"])
    if (row[key] != null && !iso(row[key])) throw Error("Invalid set timing.");
  if (
    row.setStartedAt &&
    row.completedAt &&
    Date.parse(row.completedAt) < Date.parse(row.setStartedAt)
  )
    throw Error("Set completion must follow its start.");
  for (const key of ["restSeconds", "prescribedRestSeconds"])
    if (
      row[key] != null &&
      (typeof row[key] !== "number" ||
        !Number.isFinite(row[key]) ||
        row[key] < 0 ||
        row[key] > 86400)
    )
      throw Error("Invalid rest duration.");
  if (
    row.restSource != null &&
    !["measured", "estimated", "unavailable"].includes(row.restSource)
  )
    throw Error("Invalid rest source.");
  if (
    (row.restSource === "unavailable" && row.restSeconds != null) ||
    (["measured", "estimated"].includes(row.restSource) &&
      row.restSeconds == null)
  )
    throw Error("Rest duration and source disagree.");
  if (row.weightUnit != null && !["lb", "kg"].includes(row.weightUnit))
    throw Error("Invalid weight unit.");
  if (
    row.setNumber != null &&
    (!Number.isInteger(row.setNumber) ||
      row.setNumber < 1 ||
      row.setNumber > 10000)
  )
    throw Error("Invalid set number.");
  for (const key of ["exerciseID", "setupKey"])
    if (
      row[key] != null &&
      (typeof row[key] !== "string" || row[key].length > 180)
    )
      throw Error("Invalid exercise context.");
  if (
    row.resistanceMode != null &&
    !["external", "bodyweight", "assisted", "unsupported"].includes(
      row.resistanceMode,
    )
  )
    throw Error("Invalid resistance mode.");
  if (
    row.qualityFlags != null &&
    (!Array.isArray(row.qualityFlags) ||
      row.qualityFlags.some(
        (f) => !["pain", "technique", "interrupted"].includes(f),
      ))
  )
    throw Error("Invalid set quality flags.");
}
export function metadataOf(row) {
  return Object.fromEntries(
    METADATA_FIELDS.filter((k) => row[k] !== undefined).map((k) => [
      k,
      structuredClone(row[k]),
    ]),
  );
}
export function analyticsSetTime(row) {
  const completion = Date.parse(row.completedAt);
  if (Number.isFinite(completion)) return { time: completion, source: "completion" };
  const entry = Date.parse(row.timestamp);
  return Number.isFinite(entry)
    ? { time: entry, source: "entry" }
    : { time: null, source: "missing" };
}
export function restBefore(previous, row, limits = REST_LIMITS) {
  const unavailable = (reason) => ({
    restSeconds: null,
    restSource: "unavailable",
    restReason: reason,
  });
  if (!previous) return unavailable("No preceding set");
  if ([previous, row].some((s) => s.qualityFlags?.includes("interrupted")))
    return unavailable("Interrupted");
  let start, end, source;
  if (iso(previous.completedAt) && iso(row.setStartedAt)) {
    start = previous.completedAt;
    end = row.setStartedAt;
    source = "measured";
  } else if (iso(previous.completedAt) && iso(row.completedAt)) {
    start = previous.completedAt;
    end = row.completedAt;
    source = "estimated";
  } else if (iso(previous.timestamp) && iso(row.timestamp)) {
    start = previous.timestamp;
    end = row.timestamp;
    source = "estimated";
  } else return unavailable("Missing timing");
  const seconds = (Date.parse(end) - Date.parse(start)) / 1000;
  if (
    seconds < 0 ||
    seconds > limits.maximum ||
    (source === "estimated" && seconds < limits.minimumEstimate)
  )
    return unavailable("Timing interval is unreliable");
  return {
    restSeconds: seconds,
    restSource: source,
    restReason:
      source === "estimated"
        ? "Interval includes set performance or data entry"
        : "Completion to next start",
  };
}
// A stable comparison key, not encryption; private setup text stays in the journal.
export function setupKey(notes = "") {
  let hash = 2166136261;
  for (const char of notes.trim())
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return "setup-v1-" + (hash >>> 0).toString(16);
}
