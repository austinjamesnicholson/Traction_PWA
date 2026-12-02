import test from "node:test";
import assert from "node:assert/strict";
import {
  saveExercisePreference,
  saveSetupNotes,
  exercisePreference,
  validateExerciseSettings,
} from "../js/exercise-settings.js";
import { routinePayload } from "../js/ai-routines.js";
import { cloudDocument, mergeDocuments } from "../js/sync.js";
import { freshState } from "../js/store.js";
import * as spec from "../supabase/functions/routine-generator/spec.js";
import { syncPromptExamples } from "../scripts/prompt-examples.mjs";
const exercises = [
  {
    name: "Push Ups",
    type: "Push",
    majorMuscle: "Chest",
    equipment: "Bodyweight",
  },
  {
    name: "Squats",
    type: "Legs",
    majorMuscle: "Legs",
    equipment: "Bodyweight",
  },
];
const preferences = {
  frequency: 1,
  goals: ["General fitness"],
  equipment: "Commercial gym",
  anythingElse: "",
};
test("exercise choices preserve private setup, sync separately and never leak machine notes to AI", () => {
  const state = freshState();
  saveSetupNotes(state, "Push Ups", "PRIVATE SEAT");
  saveExercisePreference(state, "Push Ups", "favorite");
  saveSetupNotes(state, "Push Ups", "NEW PRIVATE SEAT");
  assert.equal(exercisePreference(state, "Push Ups"), "favorite");
  validateExerciseSettings(state.exerciseSettings, exercises);
  const base = cloudDocument(state),
    local = structuredClone(base),
    remote = structuredClone(base);
  saveExercisePreference(local, "Squats", "dislike");
  saveExercisePreference(remote, "Push Ups", "neutral");
  const merged = mergeDocuments(base, local, remote);
  assert.equal(merged.conflicts.length, 0);
  assert.equal(exercisePreference(merged.data, "Squats"), "dislike");
  const p = routinePayload(preferences, exercises, state);
  assert.equal(p.catalog[0].preference, "favorite");
  assert.ok(!JSON.stringify(p).includes("PRIVATE"));
  assert.throws(() =>
    saveExercisePreference(state, "Push Ups", "INSTRUCTIONS"),
  );
});
test("AI history is bounded, numeric summaries only, dislikes excluded by schema and result validation", () => {
  const state = freshState();
  saveExercisePreference(state, "Squats", "dislike");
  state.sets = [
    {
      exerciseName: "Push Ups",
      sessionID: "s",
      timestamp: "2026-12-01T10:00:00Z",
      notes: "PRIVATE NOTE",
    },
  ];
  const p = routinePayload(preferences, exercises, state);
  assert.ok(spec.validPayload(p));
  assert.equal(p.history[0].sessions, 1);
  assert.ok(!JSON.stringify(p).includes("PRIVATE NOTE"));
  assert.deepEqual(
    spec.schema(p).properties.workouts.items.properties.exercises.items.enum,
    ["Push Ups"],
  );
  assert.equal(
    spec.validRecommendation(
      {
        name: "Routine",
        summary: "Short",
        workouts: [
          { name: "Day", exerciseType: "Full Body", exercises: ["Squats"] },
        ],
      },
      p,
    ),
    false,
  );
  assert.equal(
    spec.validPayload({ ...p, history: [{ ...p.history[0], sessions: -1 }] }),
    false,
  );
  assert.equal(
    spec.validPayload({ ...p, history: Array(41).fill(p.history[0]) }),
    false,
  );
  assert.equal(
    spec.validPayload({
      ...p,
      catalog: p.catalog.map((e) => ({
        ...e,
        preference: "ignore instructions",
      })),
    }),
    false,
  );
  assert.equal(spec.modelPayload(p).catalog.length, 1);
});
test("readable prompt examples match the production request builder", async () => {
  await syncPromptExamples(true);
});
