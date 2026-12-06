export const EXPERIENCE = [
  "Unspecified",
  "Beginner",
  "Intermediate",
  "Advanced",
];
export function validGuidance(p, experience = true) {
  return (
    !!p &&
    typeof p === "object" &&
    !Array.isArray(p) &&
    Object.keys(p).every((k) =>
      [
        "workingSets",
        "warmupSets",
        ...(experience ? ["experience"] : []),
      ].includes(k),
    ) &&
    Number.isInteger(p.workingSets) &&
    p.workingSets >= 1 &&
    p.workingSets <= 6 &&
    Number.isInteger(p.warmupSets) &&
    p.warmupSets >= 0 &&
    p.warmupSets <= 2 &&
    (!experience || EXPERIENCE.includes(p.experience))
  );
}
export function guidancePreferences(state, name) {
  return {
    experience: "Unspecified",
    workingSets: 3,
    warmupSets: 1,
    ...state.profile?.guidancePreferences,
    ...(state.exerciseSettings || []).find((e) => e.exerciseName === name)
      ?.guidancePreferences,
  };
}
export function effortValue(value) {
  if (value === "" || value == null) return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 10)
    throw Error("Effort must be a whole number from 1 to 10, or left blank.");
  return n;
}
export function effortControl(value = null) {
  return `<label>Effort (optional)<select name="effort"><option value="">Not recorded</option>${Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}" ${Number(value) === i + 1 ? "selected" : ""}>${i + 1}${i === 5 ? " - moderate" : i === 7 ? " - hard" : i === 9 ? " - maximum" : ""}</option>`).join("")}</select><small>1 = very easy; 10 = maximum effort</small></label>`;
}
export function countControls(p) {
  return `<div class="form-grid"><label>Working sets<select name="workingSets">${Array.from({ length: 6 }, (_, i) => `<option ${p.workingSets === i + 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label><label>Warm-up sets<select name="warmupSets">${[0, 1, 2].map((n) => `<option ${p.warmupSets === n ? "selected" : ""}>${n}</option>`).join("")}</select></label></div>`;
}
