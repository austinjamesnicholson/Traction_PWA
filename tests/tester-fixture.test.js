import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { freshState, validateState } from "../js/store.js";
import { refreshTesterFixture } from "../scripts/tester-fixture.mjs";
import { recommendationComparisons } from "../js/recommendations.js";
const exercises = JSON.parse(
    readFileSync(new URL("../data/exercises.json", import.meta.url)),
  ),
  templates = JSON.parse(
    readFileSync(new URL("../data/templates.json", import.meta.url)),
  );
test("tester fixture covers every persisted collection, types, effort levels, skips and linked guidance without cloud drafts", () => {
  const s = refreshTesterFixture(freshState(), exercises, templates);
  validateState(s, exercises, templates);
  assert.equal(s.exerciseCatalogVersion, 2);
  assert.equal(exercises.length, 182);
  assert.ok(exercises.every(exercise =>
    s.exerciseSettings.some(setting => setting.exerciseName === exercise.name)));
  assert.ok(exercises.some(exercise => exercise.equipment === "Smith machine"));
  for (const key of Object.keys(freshState()))
    if (Array.isArray(s[key]))
      assert.ok(
        s[key].length,
        `New collection ${key} needs representative tester data`,
      );
  assert.deepEqual(s.drafts, {});
  const group = s.sessions.find(session => session.groupID);
  assert.ok(group?.endedAt && group.groupPlanRevision === 1);
  assert.ok(s.sets.some(row => row.sessionID === group.sessionID));
  assert.equal(s.profile.chartOptions.dateLines, true);
  assert.equal(s.profile.chartOptions.datePlanes, false);
  assert.equal(s.profile.chartOptions.colorblind, false);
  assert.equal(s.profile.chartOptions.dateColors, false);
  assert.deepEqual([0, 1, 2].map(i => s.sessions.find(row => row.sessionID === "tester-demo-session-" + i).durationTargetMinutes), [45, 35, 40]);
  assert(s.sets.some(row => row.recordedAt));
  assert(s.aiRecommendations.some(r => r.source === "sample" && r.result.summary.includes("Progression:")));
  assert.equal(s.profile.aiSharing.identity, false);
  assert.equal(s.profile.aiSharing.machineSetup, false);
  assert.equal(s.profile.aiSharing.history, true);
  assert.equal(s.profile.guidancePreferences.preferenceMode, "suggestion");
  assert.ok(s.exerciseSettings.some((e) => e.guidancePreferences?.preferenceMode === "rule"));
  assert.deepEqual(
    new Set(s.sets.map((s) => s.setType)),
    new Set(["warmUp", "working", "dropSet"]),
  );
  assert.ok(s.sets.every((s) => s.effortScale === 5));
  assert.equal(new Set(s.skips.map((s) => s.reason)).size, 5);
  assert.ok(s.exerciseSettings.some((e) => e.preference === "favorite"));
  assert.ok(s.exerciseSettings.some((e) => e.preference === "dislike"));
  assert.ok(
    s.customRoutines[0].workouts[0].items.some((b) => b.exercises.length > 1),
  );
  assert.equal(recommendationComparisons(s, "Tester Cable Row").length, 3);
  assert.ok(
    !s.replacements.some((r) =>
      s.skips.some(
        (k) =>
          k.sessionID === r.sessionID && k.templateItemID === r.templateItemID,
      ),
    ),
  );
});
test("refresh is idempotent and fills metadata without changing existing logged values or legacy scores", () => {
  const s = freshState();
  s.sessions = [
    {
      sessionID: "sample-old",
      templateName: "Austin Push",
      startedAt: "2026-11-01T10:00:00Z",
      endedAt: "2026-11-01T11:00:00Z",
    },
  ];
  s.sets = [
    {
      setID: "old1",
      sessionID: "sample-old",
      exerciseName: exercises[0].name,
      weight: 50,
      reps: 10,
      notes: "Keep my note",
      timestamp: "2026-11-01T10:01:00Z",
    },
    {
      setID: "old2",
      sessionID: "sample-old",
      exerciseName: exercises[0].name,
      weight: 55,
      reps: 8,
      notes: "Legacy effort",
      timestamp: "2026-11-01T10:02:00Z",
      effort: 8,
      effortScale: 10,
      setType: "working",
    },
  ];
  const a = refreshTesterFixture(s, exercises, templates),
    b = refreshTesterFixture(a, exercises, templates);
  assert.deepEqual(a, b);
  assert.equal(s.sets[0].effort, undefined);
  for (const original of s.sets) {
    const row = a.sets.find((s) => s.setID === original.setID);
    assert.equal(row.weight, original.weight);
    assert.equal(row.reps, original.reps);
    assert.equal(row.timestamp, original.timestamp);
    assert.equal(row.notes, original.notes);
    assert.ok(row.setType);
    assert.ok(row.effort);
  }
  assert.equal(a.sets.find((s) => s.setID === "old2").effortScale, 10);
  assert.equal(a.sets.find((s) => s.setID === "old2").effort, 8);
});
