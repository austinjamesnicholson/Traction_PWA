export const EQUIPMENT = [
  "Bodyweight",
  "Dumbbells",
  "Barbell",
  "Stack & pin machine",
  "Smith machine",
  "Plate-loaded machine",
  "Cable machine",
  "Resistance bands",
  "Kettlebells",
  "Other",
];
export function equipmentFor(e) {
  if (e.equipment) return e.equipment;
  const n = e.name.toLowerCase();
  if (/dumbbell|goblet|weighted sit up/.test(n)) return "Dumbbells";
  if (/45deg/.test(n)) return "Other";
  if (/smith/.test(n)) return "Smith machine";
  if (/barbell|hip thrust/.test(n)) return "Barbell";
  if (/kettlebell/.test(n)) return "Kettlebells";
  if (/archer row|cable|pressdown|pushdown|face pull/.test(n))
    return "Cable machine";
  if (/plate.loaded|leg press|belt squat/.test(n))
    return "Plate-loaded machine";
  if (/machine|pulldown|leg curl|leg extension|pec dec|assisted/.test(n))
    return "Stack & pin machine";
  if (/band/.test(n)) return "Resistance bands";
  return "Bodyweight";
}
export function equipmentChoices(exercise) {
  const alternate = {
    "Goblet Squat": ["Kettlebells"],
    "Weighted Sit-Up": ["Dumbbells", "Kettlebells"],
    "Lat Pulldown": ["Cable machine"],
  };
  return [...new Set([equipmentFor(exercise), ...(alternate[exercise.name] || [])])];
}
export const exerciseID = (name) =>
  "exercise-" + name.trim().toLocaleLowerCase("en-US");
export function validatePersonalExercises(rows = []) {
  if (
    !Array.isArray(rows) ||
    rows.length > 500 ||
    new Set(rows.map((e) => e?.name?.toLowerCase())).size !== rows.length ||
    new Set(rows.map((e) => e?.id)).size !== rows.length
  )
    throw Error("Invalid personal exercise library.");
  for (const e of rows)
    if (
      !e ||
      typeof e.id !== "string" ||
      e.id.length > 180 ||
      typeof e.name !== "string" ||
      !e.name.trim() ||
      e.name.length > 120 ||
      !["Push", "Pull", "Legs", "Core", "Cardio", "Other"].includes(e.type) ||
      typeof e.majorMuscle !== "string" ||
      !e.majorMuscle.trim() ||
      e.majorMuscle.length > 160 ||
      typeof e.minorMuscle !== "string" ||
      e.minorMuscle.length > 160 ||
      typeof e.setupNotes !== "string" ||
      e.setupNotes.length > 2000 ||
      !EQUIPMENT.includes(e.equipment)
    )
      throw Error(
        "Complete the exercise name, primary muscles, movement type, and equipment.",
      );
}
export function allExercises(state, builtin) {
  const names = new Set(builtin.map((e) => e.name.toLowerCase()));
  return [
    ...builtin,
    ...(state?.customExercises || []).filter(
      (e) => !names.has(e.name.toLowerCase()),
    ),
  ].sort((a, b) => a.name.localeCompare(b.name));
}
export function addPersonalExercise(state, builtin, input) {
  const e = {
    id: exerciseID(input.name || ""),
    name: (input.name || "").trim(),
    majorMuscle: (input.majorMuscle || "").trim(),
    minorMuscle: (input.minorMuscle || "").trim(),
    type: input.type,
    equipment: input.equipment,
    setupNotes: (input.setupNotes || "").trim(),
  };
  validatePersonalExercises([e]);
  if (
    allExercises(state, builtin).some(
      (x) => x.name.toLowerCase() === e.name.toLowerCase(),
    )
  )
    throw Error("An exercise with that name already exists.");
  state.customExercises ||= [];
  state.customExercises.push(e);
  return e;
}
