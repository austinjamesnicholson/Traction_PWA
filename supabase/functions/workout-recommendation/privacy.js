export const DEFAULT_AI_SHARING = Object.freeze({
  history: true, workoutContext: true, notes: true, priorGuidance: true,
  exercisePreferences: true, identity: false, bodyMetrics: false, machineSetup: false,
});
const record = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const keys = (x, allowed) => record(x) && Object.keys(x).every((k) => allowed.includes(k));
const text = (v, max) => typeof v === "string" && v.length <= max;
export const sharingOf = (p) => ({ ...DEFAULT_AI_SHARING, ...p.sharing });
export function validOptionalAIContext(p) {
  const c = p.profileContext;
  return (p.sharing == null || (record(p.sharing) && Object.entries(p.sharing).every(([k,v]) => Object.hasOwn(DEFAULT_AI_SHARING, k) && typeof v === "boolean"))) &&
    (c == null || (keys(c, ["identity", "bodyMetrics"]) &&
      (c.identity == null || (keys(c.identity, ["firstName", "lastName"]) && Object.values(c.identity).every((v) => text(v, 80)))) &&
      (c.bodyMetrics == null || (keys(c.bodyMetrics, ["age", "sex", "heightInches", "weightLb"]) && Object.entries(c.bodyMetrics).every(([k,v]) => k === "sex" ? ["", "Male", "Female"].includes(v) : Number.isFinite(v) && v >= (k === "heightInches" ? 24 : k === "weightLb" ? 1 : 0) && v <= (k === "heightInches" ? 108 : k === "weightLb" ? 1500 : 125)))))) &&
    (p.machineSetup == null || (Array.isArray(p.machineSetup) && p.machineSetup.length <= 40 && p.machineSetup.every((r) => keys(r, ["exercise", "notes"]) && text(r.exercise, 160) && text(r.notes, 2000))));
}
export function optionalModelContext(p) {
  const sharing = sharingOf(p), profileContext = {};
  if (sharing.identity && p.profileContext?.identity) profileContext.identity = p.profileContext.identity;
  if (sharing.bodyMetrics && p.profileContext?.bodyMetrics) profileContext.bodyMetrics = p.profileContext.bodyMetrics;
  return {
    sharing,
    ...(Object.keys(profileContext).length ? { profileContext } : {}),
    ...(sharing.machineSetup && p.machineSetup ? { machineSetup: p.machineSetup.map((r) => ({ exercise: r.exercise, notes: r.notes })) } : {}),
  };
}
export function filterWorkoutSharing(p) {
  const sharing = sharingOf(p);
  const compact = (s, include) => ({ ...s, sets: include ? s.sets.map((r) => ({ ...r, note: sharing.notes ? r.note : null })) : [] });
  return {
    ...p,
    currentSession: compact(p.currentSession, sharing.workoutContext),
    previousSession: sharing.history && p.previousSession ? compact(p.previousSession, true) : null,
    recentSessions: sharing.history ? (p.recentSessions || []).map((s) => compact(s, true)) : [],
    workoutContext: sharing.workoutContext ? p.workoutContext || [] : [],
    priorGuidance: sharing.history && sharing.priorGuidance ? p.priorGuidance || [] : [],
    sessionChanges: sharing.workoutContext ? {
      alternates: p.sessionChanges.alternates,
      skips: p.sessionChanges.skips.map((s) => ({ ...s, note: sharing.notes ? s.note : null })),
    } : { alternates: [], skips: [] },
  };
}
export function filterRoutineSharing(p) {
  const sharing = sharingOf(p);
  return {
    ...p,
    history: sharing.history ? p.history || [] : [],
    anythingElse: sharing.notes ? p.anythingElse : "",
    catalog: p.catalog.map((e) => ({ ...e, preference: sharing.exercisePreferences ? e.preference : "neutral" })),
  };
}
