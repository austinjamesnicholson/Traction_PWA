import { guidancePreferences } from "./training-context.js";
import { aiSharing, optionalAIContext } from "./ai-sharing.js";
import { uid } from "./model.js";
import { previousSets, sessionSets, ordered } from "./model.js";
import { config } from "./config.js";
const cache = new Map();
const pending = new Map();
export function recommendationPayload(
  state,
  exercise,
  session,
  exercises = [],
) {
  const sharing = aiSharing(state);
  const current = sessionSets(state, session.sessionID, exercise.name);
  const previous = previousSets(state, exercise.name, session.sessionID);
  const excluded = new Set([session.sessionID, previous[0]?.sessionID]);
  const recent = [...state.sets]
    .filter(
      (s) => s.exerciseName === exercise.name && s.weight >= 0 && s.reps > 0,
    )
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, 12)
    .filter((s) => !excluded.has(s.sessionID));
  const compact = (label, date, sets) => ({
    label,
    date: new Date(date).toLocaleDateString("en-CA"),
    sets: ordered(sets).map((s, i) => ({
      set: i + 1,
      time: new Date(s.timestamp).toLocaleTimeString("en-GB"),
      weight: s.weight,
      reps: s.reps,
      note: sharing.notes ? s.notes.trim().slice(0, 2000) || null : null,
      effort: s.effort ?? null,
      effortScale: s.effortScale || 10,
      effortModel: s.effortModel ?? null,
      qualityFlags: s.qualityFlags || [],
      setType: s.setType ?? null,
    })),
  });
  return {
    ...optionalAIContext(state, [exercise.name]),
    training: { ...guidancePreferences(state, exercise.name),
      goals: state.profile?.trainingPreferences?.goals || [],
    },
    workoutContext: sharing.workoutContext ? ordered(
      state.sets.filter((s) => s.sessionID === session.sessionID),
    )
      .slice(-64)
      .map((s) => {
        const e = exercises.find((e) => e.name === s.exerciseName);
        return {
          exercise: s.exerciseName,
          majorMuscle: e?.majorMuscle || "",
          minorMuscle: e?.minorMuscle || "",
          time: s.timestamp,
          weight: s.weight,
          reps: s.reps,
          effort: s.effort ?? null,
          effortScale: s.effortScale || 10,
          effortModel: s.effortModel ?? null,
          qualityFlags: s.qualityFlags || [],
          setType: s.setType ?? null,
        };
      }) : [],
    priorGuidance: sharing.history && sharing.priorGuidance ? recommendationComparisons(state, exercise.name) : [],
    exercise: exercise.name,
    type: exercise.type,
    majorMuscle: exercise.majorMuscle,
    minorMuscle: exercise.minorMuscle,
    template: session.templateName,
    currentSession: compact("current", session.startedAt, sharing.workoutContext ? current : []),
    previousSession: sharing.history && previous.length
      ? compact("previous", previous[0].timestamp, previous)
      : null,
    recentSessions: (sharing.history ? [...new Set(recent.map((s) => s.sessionID))] : [])
      .slice(0, 3)
      .map((id, i) => {
        const sets = recent.filter((s) => s.sessionID === id);
        return compact("recent-" + (i + 1), sets[0].timestamp, sets);
      }),
    sessionChanges: sharing.workoutContext ? {
      alternates: state.replacements
        .filter((r) => r.sessionID === session.sessionID)
        .map((r) => ({
          block: r.originalBlockName,
          used: r.replacementExerciseName,
        })),
      skips: state.skips
        .filter((s) => s.sessionID === session.sessionID)
        .map((s) => ({
          block: s.exerciseName,
          note: sharing.notes ? s.note || null : null,
          reason: s.reason || null,
        })),
    } : { alternates: [], skips: [] },
  };
}
export function validRecommendation(r) {
  return (
    r &&
    ["headline", "summary"].every(
      (k) => typeof r[k] === "string" && r[k].trim() && r[k].length <= 2000,
    ) &&
    typeof r.sessionSuggestion === "string" &&
    r.sessionSuggestion.length <= 2000 &&
    Array.isArray(r.sets) &&
    r.sets.length > 0 &&
    r.sets.length <= 8 &&
    r.sets.every(
      (s) =>
        ["warmUp", "working", "dropSet"].includes(s.setType) &&
        s.unit === "lb" &&
        Number.isFinite(s.weight) &&
        s.weight >= 0 &&
        s.weight <= 5000 &&
        Number.isInteger(s.repsMin) &&
        Number.isInteger(s.repsMax) &&
        s.repsMin >= 1 &&
        s.repsMax <= 100 &&
        s.repsMin <= s.repsMax,
    )
  );
}

export function payloadSignature(payload) {
  let hash = 2166136261;
  for (const c of JSON.stringify(payload))
    hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16);
}
export const recommendationFingerprint = (
  state,
  exercise,
  session,
  exercises = [],
) =>
  payloadSignature(recommendationPayload(state, exercise, session, exercises));
export function cachedRecommendation(accountID, sessionID, exerciseName) {
  return cache.get(accountID + "|" + sessionID + "|" + exerciseName);
}
export function pendingRecommendation(accountID, sessionID, exerciseName) {
  return pending.get(accountID + "|" + sessionID + "|" + exerciseName);
}
export function clearRecommendations() {
  cache.clear();
}
export async function recommend(
  state,
  exercise,
  session,
  cloud,
  force = false,
  exercises = [],
) {
  if (!config.aiEnabled) throw new Error("AI recommendations are disabled.");
  const owner = cloud?.account?.id;
  if (!owner)
    throw new Error("Sign in to your Traction account to request guidance.");
  const key = owner + "|" + session.sessionID + "|" + exercise.name;
  if (pending.has(key)) return pending.get(key);
  if (!force && cache.has(key)) return cache.get(key);
  if (globalThis.navigator?.onLine === false)
    throw new Error(
      "AI guidance needs an internet connection. Your saved workouts are still available offline.",
    );
  const payload = recommendationPayload(state, exercise, session, exercises);
  const task = (async () => {
    const result = await cloud.requestRecommendation(payload);
    if (cloud.account?.id !== owner)
      throw new Error(
        "Your account changed. Reopen the exercise to request guidance.",
      );
    if (!validRecommendation(result))
      throw new Error(
        "The AI response did not contain valid set targets. Please retry.",
      );
    const entry = {
      id: uid(),
      sessionID: session.sessionID,
      exerciseName: exercise.name,
      result,
      fingerprint: payloadSignature(payload),
      generatedAt: new Date().toISOString(),
    };
    cache.set(key, entry);
    return entry;
  })();
  pending.set(key, task);
  try {
    return await task;
  } finally {
    if (pending.get(key) === task) pending.delete(key);
  }
}

export function savedRecommendation(state, sessionID, name) {
  return [...(state.aiRecommendations || [])]
    .filter((r) => r.sessionID === sessionID && r.exerciseName === name)
    .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt))[0];
}
export function saveRecommendation(state, entry) {
  state.aiRecommendations ||= [];
  if (!state.aiRecommendations.some((r) => r.id === entry.id))
    state.aiRecommendations.push(structuredClone(entry));
}
export function recommendationComparisons(state, name) {
  return [...(state.aiRecommendations || [])]
    .filter(
      (r) =>
        r.exerciseName === name &&
        state.sets.some((s) => s.recommendationID === r.id),
    )
    .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt))
    .slice(0, 3)
    .map((r) => ({
      generatedAt: r.generatedAt,
      suggestions: r.result.sets,
      actual: ordered(state.sets.filter((s) => s.recommendationID === r.id))
        .slice(0, 16)
        .map((s) => {
          const target = r.result.sets[s.recommendationSlot];
          return {
            slot: s.recommendationSlot,
            weight: s.weight,
            reps: s.reps,
            effort: s.effort ?? null,
            effortScale: s.effortScale || 10,
            effortModel: s.effortModel ?? null,
            qualityFlags: s.qualityFlags || [],
            setType: s.setType ?? null,
            weightDelta: target ? s.weight - target.weight : null,
            repsDelta: target
              ? s.reps -
                Math.max(target.repsMin, Math.min(target.repsMax, s.reps))
              : null,
          };
        }),
    }));
}
export function validateAIHistory(state) {
  const rows = state.aiRecommendations || [];
  if (
    !Array.isArray(rows) ||
    rows.length > 5000 ||
    new Set(rows.map((r) => r?.id)).size !== rows.length
  )
    throw Error("Invalid AI guidance history.");
  for (const r of rows)
    if (
      !r ||
      typeof r.id !== "string" ||
      !r.id ||
      r.id.length > 100 ||
      !state.sessions.some((s) => s.sessionID === r.sessionID) ||
      typeof r.exerciseName !== "string" ||
      r.exerciseName.length > 160 ||
      !Number.isFinite(Date.parse(r.generatedAt)) ||
      typeof r.fingerprint !== "string" ||
      r.fingerprint.length > 32 ||
      !validRecommendation(r.result)
    )
      throw Error("Invalid saved AI recommendation.");
  for (const s of state.sets)
    if (
      s.recommendationID != null &&
      (typeof s.recommendationID !== "string" ||
        !Number.isInteger(s.recommendationSlot) ||
        s.recommendationSlot < 0 ||
        s.recommendationSlot > 1000 ||
        !rows.some(
          (r) =>
            r.id === s.recommendationID &&
            r.sessionID === s.sessionID &&
            r.exerciseName === s.exerciseName,
        ))
    )
      throw Error("Invalid set recommendation link.");
}
