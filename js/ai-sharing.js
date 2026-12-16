export const DEFAULT_AI_SHARING = Object.freeze({
  history: true,
  workoutContext: true,
  notes: true,
  priorGuidance: true,
  exercisePreferences: true,
  identity: false,
  bodyMetrics: false,
  machineSetup: false,
});
export const aiSharing = (state) => ({ ...DEFAULT_AI_SHARING, ...state.profile?.aiSharing });
export function validAISharing(value) {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    Object.entries(value).every(([key, enabled]) => Object.hasOwn(DEFAULT_AI_SHARING, key) && typeof enabled === "boolean");
}
export function optionalAIContext(state, names = []) {
  const sharing = aiSharing(state), p = state.profile || {}, profileContext = {};
  if (sharing.identity) {
    profileContext.identity = Object.fromEntries(["firstName", "lastName"]
      .filter((k) => p[k]).map((k) => [k, p[k]]));
  }
  if (sharing.bodyMetrics) {
    const values = {
      age: p.age === "" || p.age == null ? null : Number(p.age),
      sex: p.sex || null,
      heightInches: p.feet === "" || p.inches === "" || p.feet == null || p.inches == null ? null : Number(p.feet) * 12 + Number(p.inches),
      weightLb: p.weight === "" || p.weight == null ? null : Number(p.weight),
    };
    profileContext.bodyMetrics = Object.fromEntries(Object.entries(values).filter(([,v]) => v != null));
  }
  return {
    sharing,
    ...(Object.keys(profileContext).length ? { profileContext } : {}),
    ...(sharing.machineSetup ? {
      machineSetup: (state.exerciseSettings || []).filter((r) => names.includes(r.exerciseName) && r.setupNotes?.trim())
        .slice(0, 40).map((r) => ({ exercise: r.exerciseName, notes: r.setupNotes.slice(0, 2000) })),
    } : {}),
  };
}
