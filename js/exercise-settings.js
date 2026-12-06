import { validGuidance } from "./training-context.js";
export function setupNotesFor(state, name) {
  const saved = (state.exerciseSettings || []).find(
    (e) => e.exerciseName === name,
  );
  if (saved) return saved.setupNotes;
  // Older personal exercises already lived inside the owner's private journal.
  const personal = (state.customExercises || []).find(
    (e) => e.name === name && e.source !== "master",
  );
  return personal?.setupNotes || "";
}
export function saveSetupNotes(state, name, notes) {
  if (
    typeof name !== "string" ||
    !name ||
    name.length > 160 ||
    typeof notes !== "string" ||
    notes.length > 2000
  )
    throw Error("Keep setup notes under 2,000 characters.");
  state.exerciseSettings ||= [];
  const row = {
    id: name,
    exerciseName: name,
    setupNotes: notes.trim(),
    updatedAt: new Date().toISOString(),
  };
  const existing = state.exerciseSettings.find((e) => e.id === name);
  if (existing) Object.assign(existing, row);
  else state.exerciseSettings.push(row);
}
export function validateExerciseSettings(rows = [], exercises) {
  if (
    !Array.isArray(rows) ||
    rows.length > 1000 ||
    new Set(rows.map((r) => r?.id)).size !== rows.length
  )
    throw Error("Invalid private exercise settings.");
  for (const r of rows)
    if (
      !r ||
      (r.guidancePreferences != null &&
        !validGuidance(r.guidancePreferences, false)) ||
      r.id !== r.exerciseName ||
      !exercises.some((e) => e.name === r.exerciseName) ||
      typeof r.setupNotes !== "string" ||
      r.setupNotes.length > 2000 ||
      (r.preference != null &&
        !["neutral", "favorite", "dislike"].includes(r.preference)) ||
      !Number.isFinite(Date.parse(r.updatedAt))
    )
      throw Error("Invalid private setup notes.");
}

export function exercisePreference(state, name) {
  return (
    (state.exerciseSettings || []).find((e) => e.exerciseName === name)
      ?.preference || "neutral"
  );
}
export function saveExercisePreference(state, name, preference) {
  if (!["neutral", "favorite", "dislike"].includes(preference))
    throw Error("Invalid exercise preference.");
  saveSetupNotes(state, name, setupNotesFor(state, name));
  state.exerciseSettings.find((e) => e.exerciseName === name).preference =
    preference;
}

export function saveExerciseGuidance(state, name, preferences) {
  if (preferences && !validGuidance(preferences, false))
    throw Error("Invalid set-count preferences.");
  saveSetupNotes(state, name, setupNotesFor(state, name));
  const row = state.exerciseSettings.find((e) => e.exerciseName === name);
  if (preferences) row.guidancePreferences = preferences;
  else delete row.guidancePreferences;
}
