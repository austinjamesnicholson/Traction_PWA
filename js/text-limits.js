export const TEXT_LIMITS = {
  notes: 2000,
  preferences: 2000,
  feedback: 4000,
  name: 80,
  exerciseName: 120,
  muscles: 160,
};
export function assertText(value, max, label = "Text") {
  if (typeof value !== "string" || value.length > max)
    throw Error(
      `${label} must be ${max.toLocaleString()} characters or fewer.`,
    );
  return value;
}
export function validateJournalText(state) {
  const walk = (value, depth = 0) => {
    if (depth > 20) throw Error("Journal data is nested too deeply.");
    if (typeof value === "string") assertText(value, 4000);
    else if (value && typeof value === "object")
      Object.values(value).forEach((v) => walk(v, depth + 1));
  };
  walk(state);
  for (const s of state.sets) assertText(s.notes, 2000, "Set notes");
  for (const s of state.skips) assertText(s.note, 2000, "Skip notes");
  for (const rows of Object.values(state.drafts))
    for (const row of rows) assertText(row.notes, 2000, "Draft notes");
}
