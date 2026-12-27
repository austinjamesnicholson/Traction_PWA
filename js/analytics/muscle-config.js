export const MUSCLE_ANALYTICS_VERSION = "experimental-muscle-v1";
export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;

// Experimental engineering parameters; derived values are recalculated from saved sets.
export const MUSCLE_CONFIG = Object.freeze({
  version: MUSCLE_ANALYTICS_VERSION,
  effortHSE: Object.freeze({ 1: 0, 2: 0.5, 3: 0.85, 4: 1, 5: 1 }),
  effortFatigue: Object.freeze({ 1: 0.1, 2: 0.35, 3: 0.7, 4: 1, 5: 1.4 }),
  muscleInvolvement: Object.freeze({ primary: 1, secondary: 0.5 }),
  defaultRecoveryHalfLife: 18,
  defaultExerciseFatigueCoefficient: 1,
  exerciseFatigueCoefficients: Object.freeze({}),
  hseWindowDays: 7,
  fatigueLookbackDays: 14,
  differentiatedHalfLives: Object.freeze({
    forearms: 12, biceps: 12, triceps: 12, "side delts": 12,
    "rear delts": 12, abs: 12, calves: 15, "front delts": 15,
    traps: 15, pecs: 18, lats: 18, rhomboids: 18, quads: 18,
    glutes: 21, hamstrings: 21, "lower back": 24,
  }),
});

export function recoveryHalfLife(muscleId, profile, config = MUSCLE_CONFIG) {
  const hours = profile === "differentiated"
    ? config.differentiatedHalfLives?.[muscleId] ?? config.defaultRecoveryHalfLife
    : config.defaultRecoveryHalfLife;
  if (!Number.isFinite(hours) || hours <= 0) throw Error("Invalid recovery half-life.");
  return hours;
}
