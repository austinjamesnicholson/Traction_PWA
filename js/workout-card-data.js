import { DEFAULTS } from "./analytics/config.js";
import { epley, estimatedRIR } from "./analytics/estimated-strength.js";
import { fromPounds, setPounds, weightUnit } from "./display-settings.js";
import { validSet } from "./model.js";

const DAY = 86_400_000;
const start = (session) => Date.parse(session.startedAt);

export function workoutVolume(sets, unit) {
  return sets.reduce((sum, set) => sum + fromPounds(setPounds(set), unit) * set.reps, 0);
}

function strength(set, pounds) {
  if ((set.setType && set.setType !== "working") ||
      (set.resistanceMode && set.resistanceMode !== "external") ||
      set.qualityFlags?.some((flag) => flag === "pain" || flag === "technique") ||
      Number(set.reps) > DEFAULTS.maxPossibleReps) return null;
  const failed = estimatedRIR(set) === 0 || (set.effortScale === 6 && set.effort === 6) ||
    (set.effortScale === 5 && set.effort === 5);
  return epley(pounds, Number(set.reps), failed);
}

export function workoutCardData(state, session, catalog) {
  const unit = weightUnit(state.profile);
  const byName = new Map(catalog.map((exercise) => [exercise.name, exercise]));
  const byID = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  const completed = new Map(state.sessions
    .filter((entry) => entry.endedAt && !entry.cancelledAt)
    .map((entry) => [entry.sessionID, entry]));
  const sets = state.sets.filter((set) => set.sessionID === session.sessionID);
  const muscleSets = new Map();
  let unmapped = 0;
  for (const set of sets) {
    const exercise = byID.get(set.exerciseID) || byName.get(set.exerciseName);
    const targets = new Map();
    for (const [field, score] of [["majorMuscle", 1], ["minorMuscle", 0.5]]) {
      for (const name of (exercise?.[field] || "").split(/[,;]/)) {
        const muscle = name.trim().toLowerCase();
        if (muscle && muscle !== "unknown" && !targets.has(muscle)) targets.set(muscle, score);
      }
    }
    if (!targets.size) unmapped++;
    for (const [muscle, score] of targets)
      muscleSets.set(muscle, (muscleSets.get(muscle) || 0) + score);
  }

  // Resolve older rows by name so their history still connects to the catalog.
  const exerciseKey = (set) => set.exerciseID || byName.get(set.exerciseName)?.id || set.exerciseName;
  const groups = new Map();
  const currentTime = start(session);
  const currentKeys = new Set(sets.map(exerciseKey));
  for (const set of state.sets) {
    const exercise = exerciseKey(set);
    if (!currentKeys.has(exercise)) continue;
    const logged = completed.get(set.sessionID);
    if (!logged) continue;
    const timestamp = start(logged);
    if (logged.sessionID !== session.sessionID && !(timestamp < currentTime)) continue;
    if (!validSet(set.weight, set.reps)) continue;
    const estimate = strength(set, setPounds(set));
    if (estimate == null) continue;
    const key = JSON.stringify([exercise, set.setupKey || ""]);
    if (!groups.has(key)) groups.set(key, { exercise, points: new Map() });
    const { points } = groups.get(key);
    if (estimate > (points.get(set.sessionID)?.estimate || 0))
      points.set(set.sessionID, { estimate, timestamp, set });
  }

  const records = new Set();
  const trends = new Map();
  for (const { exercise, points } of groups.values()) {
    const current = points.get(session.sessionID);
    if (!current) continue;
    const earlier = [...points.values()].filter((point) => point !== current);
    if (earlier.length && earlier.every((point) => current.estimate > point.estimate + 1e-6))
      records.add(exercise);
    const recent = earlier.filter((point) => point.timestamp >= currentTime - 30 * DAY)
      .sort((a, b) => a.timestamp - b.timestamp);
    const trend = { current, points: [...recent, current] };
    const previous = trends.get(exercise);
    if (!previous || trend.points.length > previous.points.length ||
        (trend.points.length === previous.points.length && current.estimate > previous.current.estimate))
      trends.set(exercise, trend);
  }

  const elapsed = Date.parse(session.endedAt) - currentTime;
  return {
    unit,
    volume: workoutVolume(sets, unit),
    setCount: sets.length,
    minutes: Number.isFinite(elapsed) && elapsed >= 0 ? Math.round(elapsed / 60_000) : null,
    recordCount: records.size,
    muscleSets,
    unmapped,
    trends: [...trends.values()].sort((a, b) => b.points.length - a.points.length),
  };
}
