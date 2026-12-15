import { EFFORT_MODEL } from "./set-metadata.js";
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
        "preferenceMode",
        "workingSets",
        "warmupSets",
        ...(experience ? ["experience"] : []),
      ].includes(k),
    ) &&
    (p.preferenceMode == null || ["rule", "suggestion"].includes(p.preferenceMode)) &&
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
  "Moderate",
  "Challenging",
  "Near failure",
  "Failure",
];
export const EFFORT_HINTS = [
  "5+ reps left",
  "About 3–5 left",
  "2 reps left",
  "1 rep left",
  "0 reps left",
];
export function effortValue(value, scale = 10) {
  if (value === "" || value == null) return null;
  const n = Number(value);
  if (![5, 6, 10].includes(scale) || !Number.isInteger(n) || n < 1 || n > scale)
    throw Error("Choose a valid effort level, or leave it blank.");
  return n;
}
export function effortInput(value) {
  if (String(value).startsWith("legacy:")) {
    const parts = String(value).split(":");
    const scale = parts.length === 3 ? Number(parts[1]) : 10;
    return {
      effort: effortValue(parts.at(-1), scale),
      effortScale: scale,
      effortModel: null,
    };
  }
  return {
    effort: effortValue(value, 5),
    effortScale: 5,
    effortModel: EFFORT_MODEL,
  };
}
export function effortLabel(row) {
  if (row.effort == null || row.effort === "") return "Effort not recorded";
  const scale = row.effortScale || 10;
  if (scale === 5 && row.effortModel !== EFFORT_MODEL) {
    const labels = [
      "Very Low / Too Easy",
      "Low / Easy Set",
      "Moderate",
      "High / Near Failure",
      "Very High / Failure",
    ];
    return `${row.effort}/5 - ${labels[row.effort - 1]} (previous definition)`;
  }
  return scale === 5
    ? `${row.effort}/5 - ${EFFORT_LABELS[row.effort - 1]}${EFFORT_HINTS[row.effort - 1] ? " / " + EFFORT_HINTS[row.effort - 1] : ""}`
    : `${row.effort}/${scale} (legacy)`;
}
export function effortControl(value = null, scale = 10, model = null) {
  const legacy =
    value != null && value !== "" && (scale !== 5 || model !== EFFORT_MODEL);
  return `<label>Effort (optional)<select name="effort"><option value="">Not recorded</option>${legacy ? `<option value="legacy:${scale}:${value}" selected>Keep ${value}/${scale} (legacy)</option>` : ""}${EFFORT_LABELS.map((label, i) => `<option value="${i + 1}" ${!legacy && Number(value) === i + 1 ? "selected" : ""}>${label}${EFFORT_HINTS[i] ? " - " + EFFORT_HINTS[i] : ""}</option>`).join("")}</select><small>Rate reps left with good form. Failure is optional, not a target.</small></label>`;
}
export function countControls(p) {
  return `<label>Set-count preferences<select name="preferenceMode"><option value="rule" ${p.preferenceMode !== "suggestion" ? "selected" : ""}>Rule - always follow my counts</option><option value="suggestion" ${p.preferenceMode === "suggestion" ? "selected" : ""}>Suggestion - AI may adjust with reasons</option></select><small>Suggestion lets AI adjust warm-ups and working sets using saved workout activity and history.</small></label><div class="form-grid"><label>Working sets<select name="workingSets">${Array.from({ length: 6 }, (_, i) => `<option ${p.workingSets === i + 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label><label>Warm-up sets<select name="warmupSets">${[0, 1, 2].map((n) => `<option ${p.warmupSets === n ? "selected" : ""}>${n}</option>`).join("")}</select></label></div>`;
}
