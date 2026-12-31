import { upgradeExerciseJournal } from "./exercise-migration.js";
import { validateAIHistory } from "./recommendations.js";
import { validWorkoutTarget } from "./workout-timer.js";
import { validateSetMetadata } from "./set-metadata.js";
import { effortValue } from "./training-context.js";
import {
  allExercises,
  validatePersonalExercises,
} from "./personal-exercises.js";
import { validateProfileExtras } from "./profile-model.js";
import { validateExerciseSettings } from "./exercise-settings.js";
import { validateJournalText } from "./text-limits.js";
import { validSet } from "./model.js";
import {
  validateRoutines,
  validateTemplate,
  sessionTemplate,
} from "./routines.js";
export const STORAGE_KEY = "traction-pwa-v1";
export function freshState() {
  return {
    version: 1,
    revision: 0,
    routine: "",
    customRoutines: [],
    customExercises: [],
    measurements: [],
    exerciseSettings: [],
    aiRecommendations: [],
    sessions: [],
    sets: [],
    skips: [],
    replacements: [],
    drafts: {},
    profile: { feet: "", inches: "", weight: "", age: "" },
  };
}
export function validateState(state, exercises, templates) {
  if (
    !state ||
    state.version !== 1 ||
    typeof state.routine !== "string" ||
    !["sessions", "sets", "skips", "replacements"].every((k) =>
      Array.isArray(state[k]),
    ) ||
    !state.profile ||
    typeof state.profile !== "object" ||
    !state.drafts ||
    typeof state.drafts !== "object" ||
    Array.isArray(state.drafts)
  )
    throw new Error("This is not a supported Traction backup.");
  Object.assign(state, upgradeExerciseJournal(state, exercises));
  validatePersonalExercises(state.customExercises || []);
  validateProfileExtras(state);
  exercises = allExercises(state, exercises);
  validateExerciseSettings(state.exerciseSettings || [], exercises);
  validateRoutines(state.customRoutines || [], exercises);
  if (
    !["", "austin", "lizzie"].includes(state.routine) &&
    !(state.customRoutines || []).some((r) => r.id === state.routine)
  )
    throw new Error("The active routine is missing from this journal.");
  const unique = (rows, key) =>
    rows.every((r) => r && typeof r[key] === "string" && r[key]) &&
    new Set(rows.map((r) => r[key])).size === rows.length;
  if (
    !unique(state.sessions, "sessionID") ||
    !unique(state.sets, "setID") ||
    !unique(state.skips, "skipID") ||
    !unique(state.replacements, "replacementID")
  )
    throw new Error("Backup contains missing or duplicate IDs.");
  const sessionIDs = new Set(state.sessions.map((s) => s.sessionID));
  if (
    state.sessions.some(
      (s) =>
        typeof s.templateName !== "string" ||
        !validWorkoutTarget(s.durationTargetMinutes) ||
        !Number.isFinite(Date.parse(s.startedAt)) ||
        (s.endedAt != null &&
          (!Number.isFinite(Date.parse(s.endedAt)) ||
            new Date(s.endedAt) < new Date(s.startedAt))),
    )
  )
    throw new Error("Backup contains an invalid workout.");
  if (
    state.sets.some(
      (s) =>
        !sessionIDs.has(s.sessionID) ||
        !exercises.some((e) => e.name === s.exerciseName) ||
        !validSet(s.weight, s.reps) ||
        (s.entryOrder != null &&
          (!Number.isSafeInteger(s.entryOrder) || s.entryOrder < 0)) ||
        typeof s.notes !== "string" ||
        !Number.isFinite(Date.parse(s.timestamp)),
    )
  )
    throw new Error("Backup contains an invalid set.");
  if (
    [...state.skips, ...state.replacements].some(
      (r) =>
        !sessionIDs.has(r.sessionID) ||
        typeof r.templateItemID !== "string" ||
        !Number.isFinite(Date.parse(r.timestamp)),
    )
  )
    throw new Error("Backup contains an invalid session change.");
  if (
    state.skips.some(
      (r) => typeof r.exerciseName !== "string" || typeof r.note !== "string",
    ) ||
    state.replacements.some(
      (r) =>
        typeof r.originalBlockName !== "string" ||
        !exercises.some((e) => e.name === r.replacementExerciseName),
    )
  )
    throw new Error("Backup contains an invalid session change.");
  for (const [key, rows] of Object.entries(state.drafts)) {
    const [sessionID, ...name] = key.split("|");
    if (
      !sessionIDs.has(sessionID) ||
      !exercises.some((e) => e.name === name.join("|")) ||
      !Array.isArray(rows) ||
      rows.some(
        (r) =>
          !r ||
          typeof r.id !== "string" ||
          typeof r.notes !== "string" ||
          !["string", "number"].includes(typeof r.weight) ||
          !["string", "number"].includes(typeof r.reps),
      )
    )
      throw new Error("Backup contains invalid drafts.");
  }
  for (const key of ["feet", "inches", "weight", "age"])
    if (!["string", "number"].includes(typeof state.profile[key]))
      throw new Error("Backup contains invalid profile fields.");
  for (const session of state.sessions) {
    if (session.groupID != null && (
      typeof session.groupID !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(session.groupID) ||
      !Number.isSafeInteger(session.groupPlanRevision) || session.groupPlanRevision < 1
    )) throw Error("Invalid group workout link.");
    if (
      session.cancelledAt != null &&
      (!Number.isFinite(Date.parse(session.cancelledAt)) ||
        session.cancelledAt !== session.endedAt)
    )
      throw Error("Invalid canceled workout.");
    if (
      session.scheduleMode !== undefined &&
      !["flexible", "fixed", "manual"].includes(session.scheduleMode)
    )
      throw Error("Invalid workout schedule mode.");
    if (session.templateSnapshot)
      validateTemplate(session.templateSnapshot, exercises);
    if (!session.endedAt && !sessionTemplate(session, templates))
      throw new Error("Backup has an active workout with an unknown template.");
  }
  for (const row of [...state.sets, ...Object.values(state.drafts).flat()]) {
    if (row.effortScale != null && ![5, 6, 10].includes(row.effortScale))
      throw Error("Invalid effort scale.");
    effortValue(row.effort, row.effortScale || 10);
    validateSetMetadata(row);
    if (
      row.setType != null &&
      !["warmUp", "working", "dropSet"].includes(row.setType)
    )
      throw Error("Invalid set type.");
  }
  if (
    state.skips.some(
      (s) =>
        s.reason != null &&
        ![
          "Equipment occupied",
          "Fatigue",
          "Not enough time",
          "Pain/discomfort",
          "Other",
        ].includes(s.reason),
    )
  )
    throw Error("Invalid skip reason.");
  validateAIHistory(state);
  if (
    (state.aiRecommendations || []).some(
      (r) => !exercises.some((e) => e.name === r.exerciseName),
    )
  )
    throw Error("Unknown exercise in AI guidance history.");
  validateJournalText(state);
  return state;
}
export function backupLegacyCatalog(storage, key, raw, before, after) {
  if (!raw || before?.exerciseCatalogVersion === after?.exerciseCatalogVersion) return;
  const backupKey = key + ":before-exercise-catalog-v2";
  if (storage.getItem(backupKey) === null) storage.setItem(backupKey, raw);
}
export function createStore(storage, exercises, templates) {
  let state;
  const raw = storage.getItem(STORAGE_KEY);
  try {
    if (raw) {
      const before = JSON.parse(raw);
      state = validateState(structuredClone(before), exercises, templates);
      backupLegacyCatalog(storage, STORAGE_KEY, raw, before, state);
    } else state = freshState();
  } catch {
    throw new Error(
      "Saved data could not be opened. Export the stored data before replacing it; it has not been overwritten.",
    );
  }
  let knownRaw = raw;
  return {
    get state() {
      return state;
    },
    update(change) {
      if (storage.getItem(STORAGE_KEY) !== knownRaw)
        throw new Error(
          "Traction changed in another tab. Reload this tab before saving.",
        );
      const next = structuredClone(state);
      change(next);
      next.revision = (state.revision || 0) + 1;
      validateState(next, exercises, templates);
      const nextRaw = JSON.stringify(next);
      try {
        storage.setItem(STORAGE_KEY, nextRaw);
      } catch {
        throw new Error(
          "Your device could not save this change. Free some browser storage and try again.",
        );
      }
      state = next;
      knownRaw = nextRaw;
      return state;
    },
    replace(next) {
      validateState(next, exercises, templates);
      return this.update((draft) => {
        for (const k of Object.keys(draft)) delete draft[k];
        Object.assign(draft, structuredClone(next));
      });
    },
  };
}
