import { validDuration } from "./routine-period.js";
import { aiSharing, optionalAIContext } from "./ai-sharing.js";
import { guidancePreferences } from "./training-context.js";
import { exercisePreference } from "./exercise-settings.js";
import { createRoutine, addExercise, validateRoutines } from "./routines.js";
import { assertText } from "./text-limits.js";
import { equipmentFor, equipmentChoices, EQUIPMENT } from "./personal-exercises.js";
export const GOALS = [
  "Build muscle",
  "Lose weight",
  "Build strength",
  "Improve endurance",
  "General fitness",
  "Build consistency",
];
export function routinePayload(preferences, exercises, state = {}) {
  const sharing = aiSharing(state);
  const mode = preferences.equipment || "Commercial gym";
  const available =
    mode === "Commercial gym"
      ? [...EQUIPMENT]
      : mode === "Bodyweight only"
        ? ["Bodyweight"]
        : preferences.availableEquipment || [];
  const extra = String(preferences.anythingElse || "").trim();
  assertText(extra, 2000, "Additional preferences");
  return {
    ...optionalAIContext(state, exercises.map((e) => e.name)),
    training: guidancePreferences(state),
    frequency: Number(preferences.frequency),
    durationWeeks: preferences.durationWeeks ?? null,
    goals: preferences.goals || [],
    equipment: mode,
    availableEquipment: available,
    anythingElse: sharing.notes ? extra : "",
    history: (sharing.history ? exercises : [])
      .map((e) => {
        const sets = (state.sets || [])
          .filter((s) => s.exerciseName === e.name)
          .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        return sets.length
          ? {
              exerciseName: e.name,
              sessions: new Set(sets.map((s) => s.sessionID)).size,
              savedSets: sets.length,
              lastPerformed: sets[0].timestamp,
            }
          : null;
      })
      .filter(Boolean)
      .sort((a, b) => b.lastPerformed.localeCompare(a.lastPerformed))
      .slice(0, 40),
    catalog: exercises.map((e) => ({
      name: e.name,
      preference: sharing.exercisePreferences ? exercisePreference(state, e.name) : "neutral",
      type: e.type,
      majorMuscle: e.majorMuscle,
      equipment: mode === "Home gym"
        ? equipmentChoices(e).find(choice => available.includes(choice)) || equipmentFor(e)
        : equipmentFor(e),
    })),
  };
}
export function generatedRoutine(result, preferences, exercises) {
  if (
    !result ||
    (result.durationWeeks != null && !validDuration(result.durationWeeks)) ||
    (preferences.durationWeeks != null && !validDuration(preferences.durationWeeks)) ||
    typeof result.name !== "string" ||
    !result.name.trim() ||
    result.name.length > 80 ||
    typeof result.summary !== "string" ||
    result.summary.length > 2000 ||
    !Array.isArray(result.workouts) ||
    result.workouts.length !== Number(preferences.frequency)
  )
    throw Error("The AI routine was incomplete. Please try again.");
  const r = createRoutine("custom", result.workouts.length, result.name);
  r.durationWeeks = preferences.durationWeeks ?? result.durationWeeks ?? 8;
  r.scheduleEnabled = false;
  r.aiSummary = result.summary;
  result.workouts.forEach((w, i) => {
    if (
      !w ||
      typeof w.name !== "string" ||
      !w.name.trim() ||
      w.name.length > 80 ||
      !["Full Body", "Push", "Pull", "Legs", "Core"].includes(w.exerciseType) ||
      !Array.isArray(w.exercises) ||
      w.exercises.length < 1 ||
      w.exercises.length > 8
    )
      throw Error("The AI returned an invalid workout.");
    r.workouts[i].name = w.name;
    r.workouts[i].exerciseType = w.exerciseType;
    for (const name of w.exercises) {
      const e = exercises.find((e) => e.name === name);
      if (!e) throw Error("AI suggested an exercise outside your library.");
      const allowed =
        preferences.equipment === "Commercial gym" ||
        (preferences.equipment === "Bodyweight only"
          ? equipmentFor(e) === "Bodyweight"
          : preferences.availableEquipment.includes(equipmentFor(e)));
      if (!allowed) throw Error("AI suggested equipment you do not have.");
      addExercise(r.workouts[i], name);
    }
  });
  validateRoutines([r], exercises);
  return r;
}
