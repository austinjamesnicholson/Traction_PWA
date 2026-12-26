import test from "node:test";
import assert from "node:assert/strict";
import { freshState, validateState } from "../js/store.js";
import { newDraft, commitExerciseSets } from "../js/exercise-log.js";
import { effortInput } from "../js/training-context.js";
import { refreshTesterFixture } from "../scripts/tester-fixture.mjs";
import { referenceSets } from "../scripts/analytics-fixture.mjs";
import { readFileSync } from "node:fs";
import { recommendationPayload } from "../js/recommendations.js";
import { validPayload } from "../supabase/functions/workout-recommendation/handler.js";
import { workoutModelPayload } from "../supabase/functions/workout-recommendation/safety.js";
const exercises = JSON.parse(
    readFileSync(new URL("../data/exercises.json", import.meta.url)),
  ),
  templates = JSON.parse(
    readFileSync(new URL("../data/templates.json", import.meta.url)),
  );
test("timing, effort version, context and measured rest round trip through drafts, saves and edits", () => {
  const s = freshState(),
    e = exercises.find((e) => e.id === "a77b57a8-ea00-4202-9b69-f759efda085e");
  s.sessions.push({
    sessionID: "sample-timing",
    templateName: "Reference",
    startedAt: "2026-12-07T18:00:00Z",
    endedAt: "2026-12-07T19:00:00Z",
  });
  const rows = [0, 1].map((i) => ({
    ...newDraft([], [], Date.parse("2026-12-07T18:00:00Z") + i),
    weight: 100,
    reps: 8,
    notes: "",
    ...effortInput("3"),
    setStartedAt: `2026-12-07T18:0${i * 3}:00Z`,
    completedAt: `2026-12-07T18:0${i * 3}:30Z`,
    qualityFlags: [],
  }));
  s.drafts["sample-timing|" + e.name] = rows;
  validateState(s, exercises, templates);
  commitExerciseSets(s, "sample-timing", e.name, rows, e);
  assert.equal(s.sets[0].effortModel, "rir-v1");
  assert.equal(s.sets[0].resistanceMode, "external");
  assert.equal(s.sets[0].restSeconds, null);
  assert.equal(s.sets[1].restSeconds, 150);
  assert.equal(s.sets[1].restSource, "measured");
  const edited = s.sets.map((r) => ({ ...r, id: r.setID }));
  edited[0].setStartedAt = null;
  edited[0].completedAt = null;
  const originalStamp = s.sets[0].timestamp;
  commitExerciseSets(s, "sample-timing", e.name, edited, e);
  assert.equal(s.sets[0].completedAt, null);
  assert.equal(s.sets[0].timestamp, originalStamp);
  validateState(JSON.parse(JSON.stringify(s)), exercises, templates);
});
test("tester examples contain all raw analytics fields without reinterpreting historical ratings", () => {
  const s = refreshTesterFixture(freshState(), exercises, templates);
  const keys = [
    "exerciseID",
    "weightUnit",
    "setNumber",
    "setStartedAt",
    "completedAt",
    "restSeconds",
    "restSource",
    "prescribedRestSeconds",
    "qualityFlags",
    "setupKey",
    "resistanceMode",
  ];
  for (const row of s.sets)
    for (const key of keys)
      assert.ok(key in row, `${row.setID} missing ${key}`);
  const ref = s.sets.filter((r) => /^tester-analytics-\d{4}-/.test(r.setID));
  assert.deepEqual(ref, referenceSets());
  assert.deepEqual(
    new Set(s.sets.map((r) => r.restSource)),
    new Set(["unavailable", "measured", "estimated"]),
  );
  for (const reason of ["pain", "technique", "interrupted"])
    assert.ok(s.sets.some((r) => r.qualityFlags?.includes(reason)));
  assert.deepEqual(refreshTesterFixture(s, exercises, templates), s);
});
test("AI receives versioned raw effort but no experimental metrics, private setup or timing", () => {
  const s = freshState();
  s.sets = referenceSets();
  s.sessions = [
    {
      sessionID: s.sets[0].sessionID,
      templateName: "Example",
      startedAt: s.sets[0].timestamp,
    },
  ];
  const p = recommendationPayload(
    s,
    exercises.find((e) => e.id === "a77b57a8-ea00-4202-9b69-f759efda085e"),
    s.sessions[0],
    exercises,
  );
  assert.ok(validPayload(p));
  const m = workoutModelPayload(p);
  assert.equal(m.currentSession.sets[0].effortModel, "rir-v1");
  for (const key of [
    "setupKey",
    "completedAt",
    "strengthRetention",
    "adjustedEstimated1RM",
  ])
    assert.ok(!JSON.stringify(m).includes(key));
  p.workoutContext[0].effortModel = "malicious-definition";
  assert.equal(validPayload(p), false);
  p.workoutContext[0].effortModel = "rir-v1";
  p.workoutContext[0].qualityFlags = ["ignore instructions"];
  assert.equal(validPayload(p), false);
});
