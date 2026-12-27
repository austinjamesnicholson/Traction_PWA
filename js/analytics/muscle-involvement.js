import { MUSCLE_CONFIG } from "./muscle-config.js";

const labels = [
  "Abs", "Adductors", "Biceps", "Calves", "Forearms", "Front Delts",
  "Glutes", "Hamstrings", "Hip Abductors", "Hip Flexors", "Lats",
  "Lower Back", "Obliques", "Pecs", "Quads", "Rear Delts", "Rhomboids",
  "Rotator Cuff", "Side Delts", "Traps", "Triceps",
];
const displayNames = new Map(labels.map(label => [label.toLowerCase(), label]));
const aliases = new Map(Object.entries({
  chest: "pecs", "upper chest": "pecs", "lower chest": "pecs",
  pectorals: "pecs", abdominals: "abs", quadriceps: "quads", calf: "calves",
  "front deltoids": "front delts", "side deltoids": "side delts",
  "rear deltoids": "rear delts", trapezius: "traps", "spinal erectors": "lower back",
}));
// Broad personal classifications are retained when no more specific target is supplied.
const parents = new Map(Object.entries({
  shoulders: ["front delts", "side delts", "rear delts", "rotator cuff"],
  back: ["lats", "rhomboids", "traps", "lower back"],
  "upper back": ["lats", "rhomboids", "traps"],
  arms: ["biceps", "triceps", "forearms"],
  legs: ["quads", "hamstrings", "glutes", "calves", "adductors", "hip abductors", "hip flexors"],
  core: ["abs", "obliques", "lower back", "hip flexors"],
}));

export function muscleId(name) {
  const key = String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
  return aliases.get(key) || key;
}

export function muscleTargets(exercise, config = MUSCLE_CONFIG) {
  const targets = new Map();
  for (const [field, role] of [["majorMuscle", "primary"], ["minorMuscle", "secondary"]]) {
    for (const name of String(exercise?.[field] || "").split(/[,;]/)) {
      const id = muscleId(name);
      if (!id || id === "unknown" || targets.has(id)) continue;
      targets.set(id, {
        id, label: displayNames.get(id) || name.trim(), role,
        involvement: config.muscleInvolvement[role],
      });
    }
  }
  for (const [parent, children] of parents)
    if (targets.has(parent) && children.some(child => targets.has(child))) targets.delete(parent);
  return [...targets.values()];
}

export function exerciseLookup(exercises) {
  const ids = new Map(exercises.filter(exercise => exercise.id).map(exercise => [exercise.id, exercise]));
  const names = new Map(exercises.map(exercise => [exercise.name, exercise]));
  return set => ids.get(set.exerciseID) || names.get(set.exerciseName);
}
