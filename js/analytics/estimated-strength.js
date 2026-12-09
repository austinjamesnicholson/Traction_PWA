import { EFFORT_MODEL } from "../set-metadata.js";
export function estimatedRIR(set) {
  return set.effortModel === EFFORT_MODEL &&
    set.effortScale === 5 &&
    Number.isInteger(set.effort) &&
    set.effort >= 3 &&
    set.effort <= 5
    ? 5 - set.effort
    : null;
}
export function epley(weight, reps, failure = false) {
  if (
    !(weight > 0) ||
    !Number.isFinite(weight) ||
    !Number.isInteger(reps) ||
    reps < 1
  )
    return null;
  return reps === 1 && failure ? weight : weight * (1 + reps / 30);
}
export function strengthEligibility(set, config) {
  const reasons = [];
  if (set.setType !== "working") reasons.push("not-working");
  if (
    !(set.weight > 0) ||
    !Number.isFinite(set.weight) ||
    !Number.isInteger(set.reps) ||
    set.reps < 1
  )
    reasons.push("invalid-load-or-reps");
  if (set.resistanceMode !== "external") reasons.push("unsupported-resistance");
  if (set.qualityFlags?.some((f) => ["pain", "technique"].includes(f)))
    reasons.push("pain-or-technique");
  const rir = estimatedRIR(set);
  if (rir == null)
    reasons.push(
      set.effort == null
        ? "missing-effort"
        : set.effortModel !== EFFORT_MODEL
          ? "legacy-effort-definition"
          : "uncertain-rir",
    );
  if (rir != null && set.reps + rir > config.maxPossibleReps)
    reasons.push("high-possible-reps");
  return { reasons, estimatedRIR: rir };
}
