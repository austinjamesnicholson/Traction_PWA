import { blocksFor, sessionSets } from "./model.js";
import { exerciseDraftHasChanges } from "./exercise-log.js";
import { addExercise, sessionTemplate, validateTemplate, routineEqual } from "./routines.js";

export function sessionEditDraft(session, templates, exercises) {
  if (!session || session.endedAt)
    throw Error("Only an active workout can be edited.");
  const source = sessionTemplate(session, templates);
  if (!source || session.endedAt)
    throw Error("Only an active workout can be edited.");
  return {
    ...structuredClone(source),
    id: "custom-session-" + session.sessionID,
    items: structuredClone(blocksFor(source, exercises)),
  };
}
export function moveSessionBlock(state, id, blockID, offset, templates, exercises) {
  if (offset !== -1 && offset !== 1) return false;
  const session = state.sessions.find((entry) => entry.sessionID === id);
  const draft = sessionEditDraft(session, templates, exercises);
  const index = draft.items.findIndex((block) => block.id === blockID);
  const target = index + offset;
  if (index < 0 || target < 0 || target >= draft.items.length) return false;
  [draft.items[index], draft.items[target]] = [draft.items[target], draft.items[index]];
  saveSessionEdit(state, id, draft, exercises, JSON.stringify(session.templateSnapshot || null));
  return true;
}
export function appendSessionExercise(state, id, name, templates, exercises) {
  const session = state.sessions.find((entry) => entry.sessionID === id);
  const draft = sessionEditDraft(session, templates, exercises);
  if (state.replacements.some((entry) => entry.sessionID === id && entry.replacementExerciseName === name))
    throw Error("That exercise is already in this workout.");
  addExercise(draft, name);
  saveSessionEdit(state, id, draft, exercises, JSON.stringify(session.templateSnapshot || null));
}
export function saveSessionEdit(state, id, draft, exercises, expected) {
  const session = state.sessions.find((s) => s.sessionID === id);
  if (!session || session.endedAt)
    throw Error("This workout is no longer active.");
  if (!routineEqual(session.templateSnapshot || null, JSON.parse(expected)))
    throw Error(
      "This workout changed elsewhere. Reopen the editor to keep those changes.",
    );
  validateTemplate(draft, exercises);
  const keptNames = new Set(draft.items.flatMap((b) => b.exercises));
  for (const r of state.replacements)
    if (
      r.sessionID === id &&
      draft.items.some((b) => b.id === r.templateItemID)
    )
      keptNames.add(r.replacementExerciseName);
  if (
    Object.keys(state.drafts).some(
      (key) =>
        key.startsWith(id + "|") && !keptNames.has(key.slice(id.length + 1)) &&
        exerciseDraftHasChanges(state.drafts[key], sessionSets(state, id, key.slice(id.length + 1))),
    )
  )
    throw Error("Save or discard exercise drafts before removing their block.");
  const removed = (session.templateSnapshot?.items || []).filter(
    (b) => !draft.items.some((next) => next.id === b.id),
  );
  for (const block of removed) {
    const names = [
      ...block.exercises,
      ...state.replacements
        .filter((r) => r.sessionID === id && r.templateItemID === block.id)
        .map((r) => r.replacementExerciseName),
    ];
    if (names.some((name) => state.drafts[id + "|" + name] &&
      exerciseDraftHasChanges(state.drafts[id + "|" + name], sessionSets(state, id, name))))
      throw Error(
        "Save or discard exercise drafts before removing their block.",
      );
  }
  for (const key of Object.keys(state.drafts))
    if (key.startsWith(id + "|") && !keptNames.has(key.slice(id.length + 1)))
      delete state.drafts[key];
  session.templateSnapshot = structuredClone(draft);
}
