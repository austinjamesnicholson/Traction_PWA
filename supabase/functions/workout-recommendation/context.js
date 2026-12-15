export const validQuality = (s) =>
  s.qualityFlags == null ||
  (Array.isArray(s.qualityFlags) &&
    s.qualityFlags.length <= 3 &&
    s.qualityFlags.every((f) =>
      ["pain", "technique", "interrupted"].includes(f),
    ));
export const validEffortModel = (s) =>
  s.effortModel == null || (s.effortModel === "rir-v1" && s.effortScale === 5);
const record = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const keys = (x, allowed) =>
  record(x) && Object.keys(x).every((k) => allowed.includes(k));
const text = (x, n) => typeof x === "string" && x.length <= n;
const integer = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
const number = (x, min, max) => Number.isFinite(x) && x >= min && x <= max;
export const validEffort = (x, scale = 10) =>
  [5, 6, 10].includes(scale) && (x == null || integer(x, 1, scale));
export const validSetType = (x) =>
  x == null || ["warmUp", "working", "dropSet"].includes(x);
export function validTraining(x) {
  return (
    keys(x, ["experience", "workingSets", "warmupSets", "preferenceMode", "goals"]) &&
    ["Unspecified", "Beginner", "Intermediate", "Advanced"].includes(
      x.experience,
    ) &&
    (x.preferenceMode == null || ["rule", "suggestion"].includes(x.preferenceMode)) &&
    (x.goals == null || (Array.isArray(x.goals) && x.goals.length <= 6 && x.goals.every((g) => ["Build muscle", "Lose weight", "Build strength", "Improve endurance", "General fitness", "Build consistency"].includes(g)))) &&
    integer(x.workingSets, 1, 6) &&
    integer(x.warmupSets, 0, 2)
  );
}
export function validWorkoutContext(rows) {
  return (
    Array.isArray(rows) &&
    rows.length <= 64 &&
    rows.every(
      (r) =>
        keys(r, [
          "exercise",
          "majorMuscle",
          "minorMuscle",
          "time",
          "weight",
          "reps",
          "effort",
          "effortScale",
          "effortModel",
          "qualityFlags",
          "setType",
        ]) &&
        text(r.exercise, 160) &&
        r.exercise.trim() &&
        text(r.majorMuscle, 160) &&
        text(r.minorMuscle, 160) &&
        text(r.time, 40) &&
        Number.isFinite(Date.parse(r.time)) &&
        number(r.weight, 0, 5000) &&
        integer(r.reps, 1, 1000) &&
        validEffort(r.effort, r.effortScale ?? 10) &&
        validEffortModel(r) &&
        validQuality(r) &&
        validSetType(r.setType),
    )
  );
}
const target = (s) =>
  keys(s, ["setType", "weight", "unit", "repsMin", "repsMax"]) &&
  ["warmUp", "working", "dropSet"].includes(s.setType) &&
  number(s.weight, 0, 5000) &&
  s.unit === "lb" &&
  integer(s.repsMin, 1, 100) &&
  integer(s.repsMax, s.repsMin, 100);
export function validComparisons(rows) {
  return (
    Array.isArray(rows) &&
    rows.length <= 3 &&
    rows.every(
      (r) =>
        keys(r, ["generatedAt", "suggestions", "actual"]) &&
        text(r.generatedAt, 40) &&
        Number.isFinite(Date.parse(r.generatedAt)) &&
        Array.isArray(r.suggestions) &&
        r.suggestions.length > 0 &&
        r.suggestions.length <= 8 &&
        r.suggestions.every(target) &&
        Array.isArray(r.actual) &&
        r.actual.length <= 16 &&
        r.actual.every(
          (s) =>
            keys(s, [
              "slot",
              "weight",
              "reps",
              "effort",
              "effortScale",
              "effortModel",
              "qualityFlags",
              "setType",
              "weightDelta",
              "repsDelta",
            ]) &&
            integer(s.slot, 0, 1000) &&
            number(s.weight, 0, 5000) &&
            integer(s.reps, 1, 1000) &&
            validEffort(s.effort, s.effortScale ?? 10) &&
            validEffortModel(s) &&
            validQuality(s) &&
            validSetType(s.setType) &&
            (s.weightDelta === null || number(s.weightDelta, -5000, 5000)) &&
            (s.repsDelta === null || integer(s.repsDelta, -1000, 1000)),
        ),
    )
  );
}
export function contextPayload(p) {
  return {
    ...(p.training
      ? {
          training: {
            experience: p.training.experience,
            preferenceMode: p.training.preferenceMode || "rule",
            goals: p.training.goals || [],
            workingSets: p.training.workingSets,
            warmupSets: p.training.warmupSets,
          },
        }
      : {}),
    workoutContext: (p.workoutContext || []).map((r) => ({
      exercise: r.exercise,
      majorMuscle: r.majorMuscle,
      minorMuscle: r.minorMuscle,
      time: r.time,
      weight: r.weight,
      reps: r.reps,
      effort: r.effort ?? null,
      effortScale: r.effortScale ?? 10,
      effortModel: r.effortModel ?? null,
      qualityFlags: r.qualityFlags || [],
      setType: r.setType ?? null,
    })),
    priorGuidance: (p.priorGuidance || []).map((r) => ({
      generatedAt: r.generatedAt,
      suggestions: r.suggestions.map((s) => ({
        setType: s.setType,
        weight: s.weight,
        unit: s.unit,
        repsMin: s.repsMin,
        repsMax: s.repsMax,
      })),
      actual: r.actual.map((s) => ({
        slot: s.slot,
        weight: s.weight,
        reps: s.reps,
        effort: s.effort ?? null,
        effortScale: s.effortScale ?? 10,
        effortModel: s.effortModel ?? null,
        qualityFlags: s.qualityFlags || [],
        setType: s.setType ?? null,
        weightDelta: s.weightDelta,
        repsDelta: s.repsDelta,
      })),
    })),
  };
}
