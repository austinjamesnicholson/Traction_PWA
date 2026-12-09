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
export const EFFORT_LABELS = [
  "Very easy",
  "Easy",
  "Moderate",
  "Hard",
  "Very hard",
  "Failure",
];
export function effortValue(value, scale = 10) {
  if (value === "" || value == null) return null;
  const n = Number(value);
  if (![6, 10].includes(scale) || !Number.isInteger(n) || n < 1 || n > scale)
    throw Error("Choose a valid effort level, or leave it blank.");
  return n;
}
export function effortInput(value) {
  if (String(value).startsWith("legacy:"))
    return { effort: effortValue(String(value).slice(7), 10), effortScale: 10 };
  return { effort: effortValue(value, 6), effortScale: 6 };
}
export function effortLabel(row) {
  if (row.effort == null || row.effort === "") return "Effort not recorded";
  return (row.effortScale || 10) === 6
    ? `${row.effort}/6 - ${EFFORT_LABELS[row.effort - 1]}`
    : `${row.effort}/10 (legacy)`;
}
export function effortControl(value = null, scale = 10) {
  const legacy = value != null && value !== "" && scale === 10;
  return `<label>Effort (optional)<select name="effort"><option value="">Not recorded</option>${legacy ? `<option value="legacy:${value}" selected>Keep ${value}/10 (legacy)</option>` : ""}${EFFORT_LABELS.map((label, i) => `<option value="${i + 1}" ${!legacy && Number(value) === i + 1 ? "selected" : ""}>${i + 1} - ${label}</option>`).join("")}</select><small>1 = very easy; 6 = failure</small></label>`;
}
export function countControls(p) {
  return `<div class="form-grid"><label>Working sets<select name="workingSets">${Array.from({ length: 6 }, (_, i) => `<option ${p.workingSets === i + 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label><label>Warm-up sets<select name="warmupSets">${[0, 1, 2].map((n) => `<option ${p.warmupSets === n ? "selected" : ""}>${n}</option>`).join("")}</select></label></div>`;
}
