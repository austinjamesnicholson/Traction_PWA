import { now, sessionSets } from "./model.js";
import { exerciseDraftHasChanges } from "./exercise-log.js";

export function pendingWorkoutDrafts(state, id) {
  const prefix = id + "|";
  return Object.entries(state.drafts)
    .filter(([key, rows]) => key.startsWith(prefix) &&
      exerciseDraftHasChanges(rows, sessionSets(state, id, key.slice(prefix.length))))
    .map(([key, rows]) => ({ key, exerciseName: key.slice(prefix.length), rows }))
    .sort((a, b) => a.key.localeCompare(b.key));
}
export const workoutDraftSignature = (state, id) => JSON.stringify(pendingWorkoutDrafts(state, id));

export function finishWorkout(state, id, { discardDrafts = false, expectedDrafts, timestamp = now() } = {}) {
  const current = state.sessions.find((s) => s.sessionID === id);
  if (!current || current.endedAt) throw Error("This workout is no longer active.");
  const pending = pendingWorkoutDrafts(state, id);
  if (pending.length && !discardDrafts)
    throw Error("Review unsaved changes for " + pending.map((d) => d.exerciseName).join(", ") + " before finishing.");
  if (discardDrafts && (expectedDrafts === undefined || expectedDrafts !== workoutDraftSignature(state, id)))
    throw Error("Exercise drafts changed while this dialog was open. Reopen Finish workout to review them.");
  if (!Number.isFinite(Date.parse(timestamp)) || Date.parse(timestamp) < Date.parse(current.startedAt))
    throw Error("Completion time cannot precede the workout start.");
  current.endedAt = timestamp;
  for (const key of Object.keys(state.drafts))
    if (key.startsWith(id + "|")) delete state.drafts[key];
}
