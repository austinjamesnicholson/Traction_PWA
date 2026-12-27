import { EFFORT_MODEL } from "./set-metadata.js";
import { MUSCLE_CONFIG } from "./analytics/muscle-config.js";

export function workingSetIssue(set) {
  if (set.setType !== "working")
    return set.setType === "dropSet" ? "drop-set" : set.setType === "warmUp" ? "warm-up" : "unknown-type";
  if (set.qualityFlags?.some(flag => ["pain", "technique", "interrupted"].includes(flag)))
    return "flagged";
  if (set.effort == null || set.effort === "") return "missing-effort";
  if (set.effortScale !== 5 || set.effortModel !== EFFORT_MODEL) return "legacy-effort";
  if (!Number.isInteger(set.effort) || set.effort < 1 || set.effort > 5) return "invalid-effort";
  return null;
}

function contribution(set, muscleRole, multipliers, config) {
  if (set.setType === "warmUp") return 0;
  const involvement = config.muscleInvolvement[muscleRole] ?? 0;
  if (!involvement) return 0;
  if (workingSetIssue(set)) return null;
  const effort = multipliers[set.effort];
  return Number.isFinite(effort) && effort >= 0 ? effort * involvement : null;
}

export function calculateHSE(set, muscleRole, config = MUSCLE_CONFIG) {
  return contribution(set, muscleRole, config.effortHSE, config);
}

export function calculateInitialFatigue(set, muscleRole, exercise, config = MUSCLE_CONFIG) {
  const initial = contribution(set, muscleRole, config.effortFatigue, config);
  const coefficient = (Object.hasOwn(config.exerciseFatigueCoefficients || {}, exercise?.id)
    ? config.exerciseFatigueCoefficients[exercise.id] : exercise?.fatigueCoefficient)
    ?? config.defaultExerciseFatigueCoefficient;
  return initial == null || !Number.isFinite(coefficient) || coefficient <= 0
    ? null : initial * coefficient;
}
