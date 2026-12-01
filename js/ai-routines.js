import { createRoutine, addExercise, validateRoutines } from "./routines.js";
import { assertText } from "./text-limits.js";
import { equipmentFor, EQUIPMENT } from "./personal-exercises.js";
export const GOALS = [
  "Build muscle",
  "Lose weight",
  "Build strength",
  "Improve endurance",
  "General fitness",
  "Build consistency",
];
export function routinePayload(preferences, exercises) {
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
    frequency: Number(preferences.frequency),
    goals: preferences.goals || [],
    equipment: mode,
    availableEquipment: available,
    anythingElse: extra,
    catalog: exercises.map((e) => ({
      name: e.name,
      type: e.type,
      majorMuscle: e.majorMuscle,
      equipment: equipmentFor(e),
    })),
  };
}
export function generatedRoutine(result, preferences, exercises) {
  if (
    !result ||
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
