import { options, ANALYTICS_VERSION } from "./config.js";
import { epley, strengthEligibility } from "./estimated-strength.js";
import { restBefore, REST_LIMITS } from "../set-metadata.js";
const KG_IN_LB = 2.2046226218487757;
export function convertWeight(value, from, to) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    !["lb", "kg"].includes(from) ||
    !["lb", "kg"].includes(to)
  )
    return null;
  return from === to
    ? value
    : from === "kg"
      ? value * KG_IN_LB
      : value / KG_IN_LB;
}
const retention = (value, baseline) =>
  value != null && baseline > 0 ? (value / baseline) * 100 : null;
// One exercise and one session per call. No state mutation or persisted derived values.
export function summarizeSession(rawSets, input = {}) {
  const config = options(input);
  if (!Array.isArray(rawSets)) throw Error("Expected an array of sets.");
  const identities = ["sessionID", "exerciseID", "exerciseName"].map(
    (key) => new Set(rawSets.map((s) => s[key]).filter(Boolean)),
  );
  if (identities.some((ids) => ids.size > 1))
    throw Error("Analyze one exercise session at a time.");
  const ids = rawSets.map((s) => s.setID).filter(Boolean);
  if (new Set(ids).size !== ids.length) throw Error("Duplicate set IDs.");
  const ordered = rawSets
    .map((s, index) => ({ ...s, _index: index }))
    .sort(
      (a, b) =>
        (Date.parse(a.timestamp) || 0) - (Date.parse(b.timestamp) || 0) ||
        (a.entryOrder ?? a._index) - (b.entryOrder ?? b._index),
    );
  const firstSetup = ordered.find(
    (s) =>
      strengthEligibility(
        {
          ...s,
          weight: convertWeight(
            s.weight,
            s.weightUnit || "lb",
            config.weightUnit,
          ),
        },
        config,
      ).reasons.length === 0,
  )?.setupKey;
  const points = ordered.map((s, i) => {
    const weight = convertWeight(
      s.weight,
      s.weightUnit || "lb",
      config.weightUnit,
    );
    const validReps = Number.isInteger(s.reps) && s.reps > 0;
    const volume =
      weight != null && weight >= 0 && validReps ? weight * s.reps : null;
    const normalized = { ...s, weight };
    const eligibility = strengthEligibility(normalized, config);
    if (firstSetup && s.setupKey && s.setupKey !== firstSetup)
      eligibility.reasons.push("different-setup");
    const eligible = eligibility.reasons.length === 0;
    const conventional =
      s.setType === "working" &&
      weight > 0 &&
      validReps &&
      s.resistanceMode === "external" &&
      !s.qualityFlags?.some((f) => ["pain", "technique"].includes(f)) &&
      s.reps <= config.maxPossibleReps
        ? epley(
            weight,
            s.reps,
            eligibility.estimatedRIR === 0 ||
              (s.effortScale === 5 && s.effort === 5) ||
              (s.effortScale === 6 && s.effort === 6),
          )
        : null;
    const explicitRest =
      ["measured", "estimated"].includes(s.restSource) &&
      Number.isFinite(s.restSeconds) &&
      s.restSeconds >= 0 &&
      s.restSeconds <= REST_LIMITS.maximum;
    const rest =
      s.restSource === "unavailable" ||
      s.qualityFlags?.includes("interrupted") ||
      (s.restSeconds != null && !explicitRest)
        ? { restSeconds: null, restSource: "unavailable" }
        : explicitRest
          ? { restSeconds: s.restSeconds, restSource: s.restSource }
          : restBefore(ordered[i - 1], s);
    return {
      setID: s.setID ?? null,
      setNumber: s.setNumber || i + 1,
      setType: s.setType ?? null,
      weight,
      reps: s.reps,
      volume,
      estimated1RM: conventional,
      adjustedEstimated1RM: eligible
        ? epley(
            weight,
            s.reps + eligibility.estimatedRIR,
            eligibility.estimatedRIR === 0,
          )
        : null,
      estimatedRIR: eligibility.estimatedRIR,
      eligible,
      exclusionReasons: eligibility.reasons,
      ...rest,
    };
  });
  const working = points.filter((p) => p.setType === "working"),
    drops = points.filter((p) => p.setType === "dropSet"),
    eligible = points.filter((p) => p.eligible);
  const volumeBaseline = working[0]?.volume,
    baseline = eligible[0],
    enough = eligible.length >= config.minimumEligibleSets;
  for (const p of points) {
    p.volumeRetention =
      p.setType === "working" ? retention(p.volume, volumeBaseline) : null;
    p.volumeReduction =
      p.volumeRetention == null ? null : 100 - p.volumeRetention;
    p.strengthRetention =
      enough && p.eligible
        ? retention(p.adjustedEstimated1RM, baseline.adjustedEstimated1RM)
        : null;
    p.strengthReduction =
      p.strengthRetention == null ? null : 100 - p.strengthRetention;
  }
  const last = working.at(-1),
    rests = working.filter((p) => p.restSeconds != null);
  const sources = new Set(rests.map((p) => p.restSource));
  const excluded = points.filter((p) => !p.eligible);
  const sum = (rows, field) =>
    rows.reduce((n, p) => n + (Number.isFinite(p[field]) ? p[field] : 0), 0);
  const totalRows = [...working, ...drops];
  const contextMissing = ordered.some(
    (s) => !s.setupKey || !s.exerciseID || !s.weightUnit,
  );
  return {
    calculationVersion: ANALYTICS_VERSION,
    configuration: config,
    experimental: true,
    exerciseId: ordered[0]?.exerciseID ?? null,
    exerciseName: ordered[0]?.exerciseName ?? null,
    sessionId: ordered[0]?.sessionID ?? null,
    date: ordered[0]?.completedAt || ordered[0]?.timestamp || null,
    weightUnit: config.weightUnit,
    points,
    workingSetCount: working.length,
    dropSetCount: drops.length,
    totalReps: totalRows.every((p) => Number.isInteger(p.reps) && p.reps > 0)
      ? sum(totalRows, "reps")
      : null,
    totalVolume:
      totalRows.length && totalRows.every((p) => p.volume != null)
        ? sum(totalRows, "volume")
        : null,
    dropSetVolume: drops.every((p) => p.volume != null)
      ? sum(drops, "volume")
      : null,
    firstWorkingSetE1RM: working[0]?.estimated1RM ?? null,
    baselineSetId: baseline?.setID ?? null,
    baselineSetNumber: baseline?.setNumber ?? null,
    startingAdjustedE1RM: baseline?.adjustedEstimated1RM ?? null,
    peakAdjustedE1RM: eligible.length
      ? Math.max(...eligible.map((p) => p.adjustedEstimated1RM))
      : null,
    finalAdjustedE1RM: last?.adjustedEstimated1RM ?? null,
    finalVolumeRetention: last?.volumeRetention ?? null,
    finalStrengthRetention: last?.strengthRetention ?? null,
    finalStrengthReduction: last?.strengthReduction ?? null,
    averageRestDuration: rests.length
      ? sum(rests, "restSeconds") / rests.length
      : null,
    restDurationSource:
      sources.size > 1 ? "mixed" : [...sources][0] || "unavailable",
    eligibleSetCount: eligible.length,
    excludedSetCount: excluded.length,
    exclusionReasons: [...new Set(excluded.flatMap((p) => p.exclusionReasons))],
    calculationConfidence: !enough
      ? "insufficient-data"
      : excluded.some((p) => p.setType === "working") ||
          contextMissing ||
          rests.length < Math.max(0, working.length - 1) ||
          sources.has("estimated")
        ? "limited-context"
        : "recorded-context",
    interpretation:
      "Experimental performance estimates; not a measure of fatigue, recovery, hypertrophy, or workout quality.",
  };
}
