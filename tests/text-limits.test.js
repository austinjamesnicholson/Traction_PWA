import test from "node:test";
import assert from "node:assert/strict";
import { freshState, validateState } from "../js/store.js";
import { validateJournalText } from "../js/text-limits.js";
import { routinePayload } from "../js/ai-routines.js";
import { commitExerciseSets } from "../js/exercise-log.js";
import { skipBlock } from "../js/model.js";
test("commercial-gym client payload advertises all equipment despite hidden home defaults", () => {
  const p = routinePayload(
    {
      frequency: 3,
      goals: ["Build muscle"],
      equipment: "Commercial gym",
      availableEquipment: ["Bodyweight", "Dumbbells"],
    },
    [],
  );
  assert.ok(p.availableEquipment.includes("Barbell"));
  assert.ok(p.availableEquipment.includes("Cable machine"));
  assert.ok(p.availableEquipment.includes("Stack & pin machine"));
  assert.deepEqual(
    routinePayload(
      {
        frequency: 1,
        equipment: "Bodyweight only",
        availableEquipment: ["Barbell"],
      },
      [],
    ).availableEquipment,
    ["Bodyweight"],
  );
});
test("free-text boundaries are generous but oversized preferences, stored notes and generic fields are rejected", () => {
  const p = {
    frequency: 1,
    goals: ["General fitness"],
    anythingElse: "x".repeat(2000),
  };
  assert.equal(routinePayload(p, []).anythingElse.length, 2000);
  assert.throws(
    () => routinePayload({ ...p, anythingElse: "x".repeat(2001) }, []),
    /2,000/,
  );
  const state = freshState();
  state.extra = "x".repeat(4000);
  validateJournalText(state);
  state.extra += "x";
  assert.throws(() => validateJournalText(state), /4,000/);
  const s = freshState();
  assert.throws(
    () =>
      commitExerciseSets(s, "id", "Test", [
        { weight: 10, reps: 8, notes: "x".repeat(2001) },
      ]),
    /2,000/,
  );
  assert.equal(s.sets.length, 0);
  assert.throws(
    () =>
      skipBlock(
        s,
        { sessionID: "id" },
        { id: "block", kind: "singleExercise", exercises: ["Test"] },
        "x".repeat(2001),
      ),
    /2,000/,
  );
  assert.equal(s.skips.length, 0);
  s.profile.firstName = "x".repeat(81);
  assert.throws(() => validateState(s, [], []), /profile/);
});
