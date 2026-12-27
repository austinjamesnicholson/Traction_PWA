import { HOUR, DAY, MUSCLE_CONFIG, recoveryHalfLife } from "./muscle-config.js";
import { exerciseLookup, muscleTargets } from "./muscle-involvement.js";
import { calculateHSE, calculateInitialFatigue, workingSetIssue } from "../HSE-calculation.js";
import { validSet } from "../model.js";
import { analyticsSetTime } from "../set-metadata.js";

function timestampValue(value) {
  if (value == null || value === "") return null;
  const time = value instanceof Date ? value.getTime() : typeof value === "number" ? value : Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

export function calculateRemainingFatigue({ initialFatigue, timestamp, halfLife, now = Date.now() }) {
  const time = timestampValue(timestamp);
  const at = timestampValue(now);
  if (!Number.isFinite(initialFatigue) || initialFatigue < 0 ||
      !Number.isFinite(halfLife) || halfLife <= 0 || time == null || at == null || time > at) return null;
  return initialFatigue * 2 ** (-(at - time) / HOUR / halfLife);
}

function prepareSets(sets, exercises, config) {
  const lookup = exerciseLookup(exercises);
  const ids = new Set();
  return sets.map(set => {
    if (set.setID) {
      if (ids.has(set.setID)) throw Error("Duplicate saved set ID.");
      ids.add(set.setID);
    }
    const exercise = lookup(set);
    const { time, source } = analyticsSetTime(set);
    const valid = validSet(set.weight, set.reps);
    return {
      set,
      time,
      source,
      valid,
      issue: workingSetIssue(set),
      targets: muscleTargets(exercise, config).map(target => ({
        ...target,
        hse: calculateHSE(set, target.role, config),
        initialFatigue: calculateInitialFatigue(set, target.role, exercise, config),
      })),
    };
  });
}

function parameters(input) {
  const config = input.config || MUSCLE_CONFIG;
  const at = timestampValue(input.at ?? Date.now());
  const windowDays = input.windowDays ?? config.hseWindowDays;
  const end = timestampValue(input.exposureEnd ?? at);
  const start = timestampValue(input.exposureStart ?? (end == null ? null : end - windowDays * DAY));
  const profile = input.profile || "uniform";
  if (at == null || start == null || end == null || start > end || end > at ||
      !Number.isFinite(windowDays) || windowDays <= 0 || !["uniform", "differentiated"].includes(profile) ||
      !Number.isFinite(config.fatigueLookbackDays) || config.fatigueLookbackDays <= 0)
    throw Error("Choose a valid muscle analytics period.");
  return { config, at, start, end, profile, recoveryStart: at - config.fatigueLookbackDays * DAY };
}

function newMuscle(target, params) {
  return {
    muscleId: target.id,
    muscle: target.label,
    calculatedAt: params.at,
    modelVersion: params.config.version,
    exposure: {
      directSets: 0, indirectSets: 0, fractionalSets: 0,
      workingFractionalSets: 0, ratedFractionalSets: 0,
      directHSE: 0, indirectHSE: 0, totalHSE: null,
      ratedSetCount: 0, unratedSetCount: 0, effortCoverage: null,
      initialFatigue: null, initialFatigueKnownCount: 0, initialFatigueUnknownCount: 0,
      warmUpCount: 0, dropSetCount: 0, unknownTypeCount: 0,
      missingEffortCount: 0, legacyEffortCount: 0, flaggedSetCount: 0,
      lowRepWorkingSetCount: 0, invalidSetCount: 0, missingTimestampCount: 0,
      estimatedTimestampCount: 0, isIncomplete: false,
    },
    recovery: {
      remainingFatigue: null,
      halfLifeHours: recoveryHalfLife(target.id, params.profile, params.config),
      lastTrainedTimestamp: null,
      hoursSinceLastTraining: null,
      knownContributionCount: 0,
      unknownContributionCount: 0,
      excludedDropSetCount: 0,
      estimatedTimestampCount: 0,
      missingTimestampCount: 0,
      recoveryProfile: params.profile,
      isIncomplete: false,
    },
  };
}

function addExposure(exposure, record, target) {
  const { set, issue, valid, source } = record;
  if (!valid) { exposure.invalidSetCount++; return; }
  if (target.role === "primary") exposure.directSets++;
  else exposure.indirectSets++;
  exposure.fractionalSets += target.involvement;
  if (source === "entry") exposure.estimatedTimestampCount++;
  if (issue === "warm-up") { exposure.warmUpCount++; return; }
  if (issue === "drop-set") { exposure.dropSetCount++; return; }
  if (issue === "unknown-type") { exposure.unknownTypeCount++; return; }
  exposure.workingFractionalSets += target.involvement;
  if (Number(set.reps) === 1) exposure.lowRepWorkingSetCount++;
  if (target.hse == null) {
    exposure.unratedSetCount++;
    if (issue === "missing-effort") exposure.missingEffortCount++;
    if (issue === "legacy-effort") exposure.legacyEffortCount++;
    if (issue === "flagged") exposure.flaggedSetCount++;
  } else {
    exposure.ratedSetCount++;
    exposure.ratedFractionalSets += target.involvement;
    if (target.role === "primary") exposure.directHSE += target.hse;
    else exposure.indirectHSE += target.hse;
  }
  if (target.initialFatigue == null) exposure.initialFatigueUnknownCount++;
  else {
    exposure.initialFatigueKnownCount++;
    exposure.initialFatigue = (exposure.initialFatigue ?? 0) + target.initialFatigue;
  }
}

function addRecovery(recovery, record, target, at) {
  if (record.issue === "warm-up") return;
  if (!record.valid || target.initialFatigue == null) {
    recovery.unknownContributionCount++;
    if (record.issue === "drop-set") recovery.excludedDropSetCount++;
    return;
  }
  const load = calculateRemainingFatigue({
    initialFatigue: target.initialFatigue, timestamp: record.time,
    halfLife: recovery.halfLifeHours, now: at,
  });
  if (load == null) { recovery.unknownContributionCount++; return; }
  recovery.knownContributionCount++;
  if (record.source === "entry") recovery.estimatedTimestampCount++;
  recovery.remainingFatigue = (recovery.remainingFatigue ?? 0) + load;
}

function summarizePrepared(records, params) {
  const { at, start, end, recoveryStart } = params;
  const muscles = new Map();
  const quality = { invalidTimestampCount: 0, afterEvaluationCount: 0, unmappedExposureSetCount: 0, unmappedRecoverySetCount: 0 };
  for (const record of records) {
    const { time, valid, issue, targets } = record;
    if (time != null && time > at) { quality.afterEvaluationCount++; continue; }
    const inExposure = time != null && time >= start && time <= end;
    const inRecovery = time != null && time >= recoveryStart;
    if (time == null) quality.invalidTimestampCount++;
    if (valid && !targets.length) {
      if (inExposure || time == null) quality.unmappedExposureSetCount++;
      if (inRecovery || time == null) quality.unmappedRecoverySetCount++;
    }
    for (const target of targets) {
      if (!muscles.has(target.id)) muscles.set(target.id, newMuscle(target, params));
      const { exposure, recovery } = muscles.get(target.id);
      if (time == null) {
        if (issue !== "warm-up") {
          exposure.missingTimestampCount++;
          recovery.missingTimestampCount++;
          recovery.unknownContributionCount++;
        }
        continue;
      }
      if (valid && issue !== "warm-up" &&
          (recovery.lastTrainedTimestamp == null || time > recovery.lastTrainedTimestamp))
        recovery.lastTrainedTimestamp = time;
      if (inExposure) addExposure(exposure, record, target);
      if (inRecovery) addRecovery(recovery, record, target, at);
    }
  }
  for (const { exposure, recovery } of muscles.values()) {
    exposure.effortCoverage = exposure.workingFractionalSets
      ? exposure.ratedFractionalSets / exposure.workingFractionalSets : null;
    exposure.isIncomplete = !!(exposure.unratedSetCount || exposure.dropSetCount ||
      exposure.unknownTypeCount || exposure.invalidSetCount || exposure.missingTimestampCount);
    // A known zero (e.g. effort 1) is distinct from an entirely unknown estimate.
    const unknownExposure = exposure.unratedSetCount || exposure.dropSetCount ||
      exposure.unknownTypeCount || exposure.invalidSetCount || exposure.missingTimestampCount;
    exposure.totalHSE = exposure.ratedSetCount || !unknownExposure
      ? exposure.directHSE + exposure.indirectHSE : null;
    if (!exposure.initialFatigueKnownCount && !unknownExposure) exposure.initialFatigue = 0;
    recovery.isIncomplete = recovery.unknownContributionCount > 0;
    if (!recovery.isIncomplete && !recovery.knownContributionCount) recovery.remainingFatigue = 0;
    recovery.hoursSinceLastTraining = recovery.lastTrainedTimestamp == null
      ? null : (at - recovery.lastTrainedTimestamp) / HOUR;
  }
  return {
    calculatedAt: at,
    modelVersion: params.config.version,
    exposureStart: start, exposureEnd: end,
    recoveryStart, recoveryProfile: params.profile,
    muscles: [...muscles.values()].sort((a, b) => a.muscle.localeCompare(b.muscle)),
    dataQuality: quality,
  };
}

// Pass only saved journal sets. Summaries are deterministic and never persisted.
export function summarizeMuscles(sets, exercises, input = {}) {
  const params = parameters(input);
  return summarizePrepared(prepareSets(sets, exercises, params.config), params);
}

// Reconstruct each point using all preceding history, including sets before the chart range.
export function muscleFatigueHistory(sets, exercises, muscle, input = {}) {
  const params = parameters(input);
  const steps = input.steps ?? 32;
  if (!Number.isInteger(steps) || steps < 1 || steps > 96) throw Error("Invalid history resolution.");
  const records = prepareSets(sets, exercises, params.config)
    .filter(record => record.targets.some(target => target.id === muscle))
    .map(record => ({ ...record, targets: record.targets.filter(target => target.id === muscle) }));
  if (!records.length) return [];
  return Array.from({ length: steps + 1 }, (_, index) => {
    const at = params.start + (params.end - params.start) * index / steps;
    const result = summarizePrepared(records, parameters({
      at, profile: params.profile, config: params.config,
    })).muscles[0]?.recovery;
    return {
      at,
      value: result ? result.remainingFatigue : 0,
      isIncomplete: result?.isIncomplete || false,
      estimatedTimestampCount: result?.estimatedTimestampCount || 0,
    };
  });
}
