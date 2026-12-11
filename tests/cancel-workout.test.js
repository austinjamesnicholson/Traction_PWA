import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cancelWorkout, completedWorkout } from "../js/model.js";
import { freshState, validateState } from "../js/store.js";
import { nextFlexibleWorkout } from "../js/schedule.js";
import { createRoutine, addExercise } from "../js/routines.js";
import { cloudDocument, mergeDocuments } from "../js/sync.js";
import { dashboard } from "../js/views/dashboard.js";
import { history, bindHistory } from "../js/views/history.js";
import { session, bindSession } from "../js/views/workouts.js";
const ex = JSON.parse(
    readFileSync(new URL("../data/exercises.json", import.meta.url)),
  ),
  templates = JSON.parse(
    readFileSync(new URL("../data/templates.json", import.meta.url)),
  );
function data() {
  const s = freshState();
  s.sessions = [
    {
      sessionID: "cancel-me",
      templateID: templates[0].id,
      templateName: templates[0].name,
      templateSnapshot: structuredClone(templates[0]),
      startedAt: "2026-12-11T12:00:00.000Z",
      endedAt: null,
    },
  ];
  return s;
}
test("cancel closes only its active workout, preserves saved data, discards only that workout's drafts and survives sync", () => {
  const s = data();
  s.sets = [
    {
      setID: "kept",
      sessionID: "cancel-me",
      exerciseName: ex[0].name,
      weight: 10,
      reps: 8,
      notes: "Keep",
      timestamp: "2026-12-11T12:01:00.000Z",
    },
  ];
  s.drafts = {
    "cancel-me|exercise": [{ weight: "10", reps: "8" }],
    "another|exercise": [{ weight: "20", reps: "8" }],
  };
  const saved = structuredClone(s.sets);
  cancelWorkout(s, "cancel-me", "2026-12-11T12:02:00.000Z");
  assert.equal(completedWorkout(s.sessions[0]), false);
  assert.equal(s.sessions.filter((s) => !s.endedAt).length, 0);
  assert.deepEqual(s.sets, saved);
  assert.ok(!s.drafts["cancel-me|exercise"]);
  assert.ok(s.drafts["another|exercise"]);
  s.drafts = {};
  validateState(s, ex, templates);
  validateState(cloudDocument(s), ex, templates);
  assert.equal(cloudDocument(s).sessions[0].cancelledAt, s.sessions[0].endedAt);
  assert.throws(() => cancelWorkout(s, "cancel-me"), /no longer active/);
});
test("canceled sessions never advance the Flexible sequence or appear as completed in history", () => {
  const r = createRoutine("ppl", 3);
  r.workouts.forEach((w) => addExercise(w, ex[0].name));
  const s = data();
  Object.assign(s.sessions[0], {
    routineID: r.id,
    templateID: r.workouts[0].id,
  });
  cancelWorkout(s, "cancel-me", "2026-12-11T12:02:00.000Z");
  assert.equal(
    nextFlexibleWorkout(r, s.sessions, new Date("2026-12-12")).id,
    r.workouts[0].id,
  );
  const ctx = { store: { state: s }, exercises: ex, templates };
  assert.match(history(ctx, "cancel-me"), /Canceled/);
  assert.match(session(ctx, "cancel-me"), /canceled/);
  const before = freshState();
  assert.equal(
    dashboard({ store: { state: s }, exercises: ex }),
    dashboard({ store: { state: before }, exercises: ex }),
  );
});
test("history status filters keep cancellation separate from completed and active workouts", () => {
  const s = data();
  cancelWorkout(s, "cancel-me", "2026-12-11T12:02:00.000Z");
  s.sessions.push({
    ...s.sessions[0],
    sessionID: "complete",
    cancelledAt: undefined,
  });
  s.sessions.push({
    ...s.sessions[0],
    sessionID: "active",
    cancelledAt: undefined,
    endedAt: null,
  });
  const nodes = {
    "#history-list": { innerHTML: "" },
    "#history-search": { value: "" },
    "#history-status": { value: "completed" },
  };
  const old = globalThis.document;
  globalThis.document = {
    querySelector: (q) => nodes[q] || null,
    querySelectorAll: () => [],
  };
  try {
    bindHistory({ store: { state: s } }, null);
    assert.match(nodes["#history-list"].innerHTML, /#history\/complete/);
    assert.ok(!nodes["#history-list"].innerHTML.includes("cancel-me"));
    nodes["#history-status"].value = "cancelled";
    nodes["#history-status"].onchange();
    assert.match(nodes["#history-list"].innerHTML, /Canceled/);
    assert.ok(!nodes["#history-list"].innerHTML.includes("#history/complete"));
  } finally {
    globalThis.document = old;
  }
});
test("invalid cancellation metadata is rejected and concurrent finish/cancel creates an explicit sync conflict", () => {
  const b = data(),
    c = structuredClone(b),
    f = structuredClone(b);
  cancelWorkout(c, "cancel-me", "2026-12-11T12:02:00.000Z");
  f.sessions[0].endedAt = "2026-12-11T12:03:00.000Z";
  assert.ok(mergeDocuments(b, c, f).conflicts.includes("sessions/cancel-me"));
  c.sessions[0].cancelledAt = "invalid";
  assert.throws(() => validateState(c, ex, templates));
  assert.throws(() => cancelWorkout(b, "cancel-me", "2020-01-01"));
  assert.equal(b.sessions[0].endedAt, null);
});
