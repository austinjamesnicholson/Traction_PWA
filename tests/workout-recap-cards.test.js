import test from "node:test";
import assert from "node:assert/strict";
import { workoutCardData } from "../js/workout-card-data.js";
import { bindHistory, history } from "../js/views/history.js";

const workout = (sessionID, day, extra = {}) => ({
  sessionID,
  templateName: "Push <day>",
  startedAt: `2026-12-${day}T18:00:00Z`,
  endedAt: `2026-12-${day}T18:58:00Z`,
  ...extra,
});
const set = (sessionID, weight, extra = {}) => ({
  sessionID, exerciseName: "Bench <press>", weight, reps: 6, ...extra,
});
const exercises = [{
  id: "bench", name: "Bench <press>", majorMuscle: "Pecs", minorMuscle: "Triceps",
}];

test("recap uses saved sets, display units, and earlier comparable workouts", () => {
  const current = workout("current", 20);
  const state = {
    profile: { weightUnit: "kg" },
    sessions: [current, workout("earlier", 10), workout("later", 21),
      workout("cancelled", 15, { cancelledAt: "2026-12-15T18:58:00Z" })],
    sets: [
      set("current", 60, { exerciseID: "bench", weightUnit: "kg" }),
      set("current", 50, { weightUnit: "kg", setType: "warmUp" }),
      set("current", 0, { exerciseName: "Unmapped" }),
      set("earlier", 110),
      set("earlier", 220, { setupKey: "different" }),
      set("earlier", 220, { resistanceMode: "assisted" }),
      set("later", 300),
      set("cancelled", 300),
    ],
    drafts: { current: [set("current", 500)] },
  };
  const before = structuredClone(state);
  const result = workoutCardData(state, current, exercises);
  assert.equal(result.unit, "kg");
  assert.ok(Math.abs(result.volume - 660) < 0.01);
  assert.equal(result.minutes, 58);
  assert.equal(result.setCount, 3);
  assert.equal(result.recordCount, 1);
  assert.equal(result.unmapped, 1);
  assert.deepEqual([...result.muscleSets], [["pecs", 2], ["triceps", 1]]);
  assert.deepEqual(result.trends[0].points.map((point) => point.set.sessionID), ["earlier", "current"]);
  assert.deepEqual(state, before);
});

test("completed recap opens cards and the exercise picker updates the trend", () => {
  const current = workout("current", 20);
  const canceled = workout("canceled", 21, { cancelledAt: "2026-12-21T18:55:00Z" });
  const state = {
    sessions: [current, canceled, workout("active", 22, { endedAt: null })],
    sets: [set("current", 100), set("current", 40, { exerciseName: "Row" })],
    skips: [], replacements: [],
  };
  const ctx = { store: { state }, exercises };
  assert.match(history(ctx, "current"), /View workout cards/);
  assert.doesNotMatch(history(ctx, "canceled"), /View workout cards/);
  assert.doesNotMatch(history(ctx, "active"), /View workout cards/);
  const button = {}, picker = { value: "1" }, trend = {}, done = {};
  const dialog = {
    querySelector: (selector) => ({
      form: {}, "#recap-trend-exercise": picker, "#recap-trend": trend,
      ".actions [data-close]": done,
    })[selector],
    querySelectorAll: () => [],
    showModal() { this.open = true; },
  };
  const priorDocument = globalThis.document;
  globalThis.document = {
    querySelector: (selector) => ({ "#modal": dialog, "#view-workout-cards": button })[selector],
    querySelectorAll: () => [],
  };
  try {
    bindHistory(ctx, "current");
    button.onclick();
    assert.equal(dialog.open, true);
    assert.equal(done.textContent, "Done");
    assert.match(dialog.innerHTML, /Push &lt;day&gt;/);
    assert.match(dialog.innerHTML, /Bench &lt;press&gt;/);
    assert.match(dialog.innerHTML, /data-muscle="pecs"[^>]*--heat:100%/);
    assert.match(dialog.innerHTML, /No earlier comparable sets/);
    picker.onchange();
    assert.match(trend.innerHTML, /<h3>Row<\/h3>/);
  } finally {
    if (priorDocument === undefined) delete globalThis.document;
    else globalThis.document = priorDocument;
  }
});
