import { migrateLegacySet } from "./exercise-migration.js";
import { muscleTargets, exerciseLookup } from "./analytics/muscle-involvement.js";
import { DAY } from "./analytics/muscle-config.js";
import { analyticsSetTime } from "./set-metadata.js";
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const ordered = (sets) =>
  [...sets].sort(
    (a, b) =>
      new Date(a.timestamp) - new Date(b.timestamp) ||
      (a.entryOrder ?? 0) - (b.entryOrder ?? 0),
  );
export function sessionSets(state, sessionID, exerciseName) {
  return ordered(
    state.sets.filter(
      (s) =>
        s.sessionID === sessionID &&
        (!exerciseName || s.exerciseName === exerciseName),
    ),
  );
}
export function previousSets(state, exerciseName, activeID) {
  const sets = state.sets.filter(
    (s) => s.exerciseName === exerciseName && s.sessionID !== activeID,
  );
  const latest = [...sets].sort(
    (a, b) => new Date(b.timestamp) - new Date(a.timestamp),
  )[0];
  return latest
    ? ordered(sets.filter((s) => s.sessionID === latest.sessionID))
    : [];
}
export function validSet(weight, reps) {
  return (
    weight !== "" &&
    weight != null &&
    reps !== "" &&
    reps != null &&
    Number.isFinite(Number(weight)) &&
    Number(weight) >= 0 &&
    Number(weight) <= 5000 &&
    Number.isInteger(Number(reps)) &&
    Number(reps) > 0 &&
    Number(reps) <= 1000
  );
}
export function recentVolume(state, exercises, at = new Date()) {
  const cutoff = +at - 7 * DAY;
  const findExercise = exerciseLookup(exercises);
  const totals = new Map();
  for (const set of state.sets) {
    const { time: timestamp } = analyticsSetTime(set);
    if (
      !Number.isFinite(timestamp) || timestamp < cutoff || timestamp > +at ||
      !validSet(set.weight, set.reps)
    )
      continue;
    for (const target of muscleTargets(findExercise(set))) {
      const total = totals.get(target.id) || {
        muscle: target.label,
        primary: 0,
        secondary: 0,
        primaryCount: 0,
        secondaryCount: 0,
      };
      total[target.role] += target.involvement;
      if (target.role === "primary") total.primaryCount++;
      else total.secondaryCount++;
      totals.set(target.id, total);
    }
  }
  return [...totals.values()]
    .map((v) => ({ ...v, total: v.primary + v.secondary }))
    .sort((a, b) => b.total - a.total || a.muscle.localeCompare(b.muscle));
}
export function blocksFor(template, exercises) {
  return template.items.length || template.id.startsWith("custom-")
    ? template.items
    : exercises
        .filter((e) => e.type === template.exerciseType)
        .map((e) => ({
          id: e.id,
          title: e.name,
          subtitle: "",
          kind: "singleExercise",
          exercises: [e.name],
        }));
}
export function blockStatus(state, sessionID, block) {
  const replacement = state.replacements.find(
    (r) => r.sessionID === sessionID && r.templateItemID === block.id,
  );
  const names = [...block.exercises, replacement?.replacementExerciseName];
  if (
    state.sets.some(
      (s) => s.sessionID === sessionID && names.includes(s.exerciseName),
    )
  )
    return "Completed";
  if (
    state.skips.some(
      (s) => s.sessionID === sessionID && s.templateItemID === block.id,
    )
  )
    return "Skipped";
  return replacement ? "Alternate selected" : "Ready";
}
export function replaceBlock(state, session, block, name) {
  state.skips = state.skips.filter(
    (s) => s.sessionID !== session.sessionID || s.templateItemID !== block.id,
  );
  state.replacements = state.replacements.filter(
    (r) => r.sessionID !== session.sessionID || r.templateItemID !== block.id,
  );
  state.replacements.push({
    replacementID: uid(),
    sessionID: session.sessionID,
    templateName: session.templateName,
    originalBlockName: block.title,
    templateItemID: block.id,
    replacementExerciseName: name,
    timestamp: now(),
  });
}
export const SKIP_REASONS = [
  "Equipment occupied",
  "Fatigue",
  "Not enough time",
  "Pain/discomfort",
  "Other",
];
export function skipBlock(state, session, block, note, reason = null) {
  if (reason != null && !SKIP_REASONS.includes(reason))
    throw Error("Choose a valid skip reason.");
  if (typeof note !== "string" || note.length > 2000)
    throw Error("Skip notes must be 2,000 characters or fewer.");
  state.replacements = state.replacements.filter(
    (r) => r.sessionID !== session.sessionID || r.templateItemID !== block.id,
  );
  state.skips = state.skips.filter(
    (s) => s.sessionID !== session.sessionID || s.templateItemID !== block.id,
  );
  state.skips.push({
    skipID: uid(),
    sessionID: session.sessionID,
    templateName: session.templateName,
    exerciseName:
      block.kind === "singleExercise" ? block.exercises[0] : block.title,
    templateItemID: block.id,
    note,
    reason,
    timestamp: now(),
  });
}
export function importLegacy(current, input, exercises) {
  if (!input || !Array.isArray(input.setEntries))
    throw new Error("Choose a Traction setEntryLibrary JSON file.");
  const next = structuredClone(current);
  let count = 0;
  let excludedLegacy = 0;
  const seen = new Set(next.sets.map((s) => s.setID));
  for (const original of input.setEntries) {
    const row = migrateLegacySet(original, exercises);
    if (!row) { excludedLegacy++; continue; }
    if (
      !row.setID ||
      !row.sessionID ||
      !exercises.some((e) => e.name === row.exerciseName) ||
      !validSet(row.weight, row.reps) ||
      !Number.isFinite(Date.parse(row.timestamp)) ||
      !row.templateName
    )
      throw new Error(
        "Import contains an invalid set or unknown exercise. No data was changed.",
      );
    if (seen.has(row.setID)) continue;
    next.sets.push({
      ...row,
      weight: Number(row.weight),
      reps: Number(row.reps),
      notes: String(row.notes || ""),
    });
    seen.add(row.setID);
    count++;
    let session = next.sessions.find((s) => s.sessionID === row.sessionID);
    if (!session) {
      session = {
        sessionID: row.sessionID,
        templateName: row.templateName,
        startedAt: row.timestamp,
        endedAt: row.timestamp,
      };
      next.sessions.push(session);
    } else if (!session.endedAt)
      throw new Error("Import conflicts with an active workout.");
    if (new Date(row.timestamp) < new Date(session.startedAt))
      session.startedAt = row.timestamp;
    if (new Date(row.timestamp) > new Date(session.endedAt))
      session.endedAt = row.timestamp;
  }
  return { state: next, count, excludedLegacy };
}

export const completedWorkout = (session) =>
  Boolean(session.endedAt) && !session.cancelledAt;
export function cancelWorkout(state, id, timestamp = now()) {
  const session = state.sessions.find((s) => s.sessionID === id);
  if (!session || session.endedAt)
    throw Error("This workout is no longer active.");
  if (
    !Number.isFinite(Date.parse(timestamp)) ||
    Date.parse(timestamp) < Date.parse(session.startedAt)
  )
    throw Error("Cancellation time cannot precede the workout start.");
  session.endedAt = timestamp;
  session.cancelledAt = timestamp;
  for (const key of Object.keys(state.drafts))
    if (key.startsWith(id + "|")) delete state.drafts[key];
}
