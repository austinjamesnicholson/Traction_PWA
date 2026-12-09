export const ANALYTICS_VERSION = "experimental-epley-v1";
export const DEFAULTS = Object.freeze({
  maxPossibleReps: 12,
  minimumEligibleSets: 2,
  weightUnit: "lb",
});
export function options(input = {}) {
  const o = { ...DEFAULTS, ...input };
  if (
    !Number.isInteger(o.maxPossibleReps) ||
    o.maxPossibleReps < 1 ||
    o.maxPossibleReps > 100 ||
    !Number.isInteger(o.minimumEligibleSets) ||
    o.minimumEligibleSets < 2 ||
    !["lb", "kg"].includes(o.weightUnit)
  )
    throw Error("Invalid analytics configuration.");
  return o;
}
