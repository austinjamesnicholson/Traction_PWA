import test from "node:test";
import assert from "node:assert/strict";
import {
  summarizeSession,
  convertWeight,
  estimatedRIR,
} from "../js/analytics/index.js";
import {
  referenceSets,
  REFERENCE_SESSIONS,
} from "../scripts/analytics-fixture.mjs";
import { restBefore, validateSetMetadata } from "../js/set-metadata.js";
import { effortInput, effortLabel } from "../js/training-context.js";
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 0.000001, `${actual} != ${expected}`);
const rows = (date = "2026-12-07") =>
  referenceSets().filter((s) => s.sessionID.endsWith(date));
test("six reference sessions match the roadmap at full precision", () => {
  const expected = [
    [3885, 246.6666666667, 90],
    [4440, 252.8333333333, 90.243902439],
    [3800, 247, 89.7435897436],
    [3350, 234.3333333333, 97.2972972973],
    [4370, 253.3333333333, 90],
    [4095, 253.5, 92.3076923077],
  ];
  REFERENCE_SESSIONS.forEach(([date], i) => {
    const s = summarizeSession(rows(date));
    near(s.totalVolume, expected[i][0]);
    near(s.startingAdjustedE1RM, expected[i][1]);
    near(s.finalStrengthRetention, expected[i][2]);
    assert.equal(s.averageRestDuration, null);
    assert.equal(s.restDurationSource, "unavailable");
  });
});
test("December 7 distinguishes volume loss from estimated strength loss", () => {
  const s = summarizeSession(rows());
  assert.deepEqual(
    s.points.map((p) => p.estimatedRIR),
    [1, 1, 0],
  );
  assert.deepEqual(
    s.points.map((p) => p.volume),
    [1560, 1365, 1170],
  );
  assert.deepEqual(
    s.points.map((p) => p.volumeRetention),
    [100, 87.5, 75],
  );
  assert.deepEqual(
    s.points.map((p) => p.adjustedEstimated1RM),
    [253.5, 247, 234],
  );
  near(s.points[1].strengthRetention, 97.4358974359);
  near(s.finalStrengthReduction, 7.6923076923);
});
test("November 30 allows volume above 100 without claiming a strength gain", () => {
  const s = summarizeSession(rows("2026-11-30"));
  near(s.finalVolumeRetention, 110.5263157895);
  assert.ok(s.finalStrengthRetention < 100);
  assert.ok(
    s.startingAdjustedE1RM <
      summarizeSession(rows("2026-11-27")).startingAdjustedE1RM,
  );
});
test("warmups and drops do not become strength baselines; original set numbers and gaps survive", () => {
  const r = rows();
  r[0].setType = "warmUp";
  r[1].setNumber = 4;
  r[2].setNumber = 7;
  const s = summarizeSession(r);
  assert.equal(s.baselineSetId, r[1].setID);
  assert.equal(s.baselineSetNumber, 4);
  assert.equal(s.points[0].strengthRetention, null);
  r[2].setType = "dropSet";
  const d = summarizeSession(r);
  assert.equal(d.totalVolume, 2535);
  assert.equal(d.dropSetVolume, 1170);
  assert.equal(d.finalStrengthRetention, null);
});
test("eligibility is conservative and legacy effort never becomes precise RIR", () => {
  for (const change of [
    { effort: null },
    { effort: 1 },
    { effort: 2 },
    { effortModel: null },
    { effortScale: 10, effort: 8 },
    { reps: 13 },
    { resistanceMode: "bodyweight" },
    { resistanceMode: "assisted" },
    { qualityFlags: ["pain"] },
    { qualityFlags: ["technique"] },
    { weight: -1 },
  ]) {
    const r = rows();
    Object.assign(r[1], change);
    const s = summarizeSession(r);
    assert.equal(s.points[1].eligible, false, JSON.stringify(change));
    assert.equal(s.points[1].strengthRetention, null);
    assert.equal(s.points[2].setNumber, 3);
  }
  assert.equal(estimatedRIR({ effort: 5, effortScale: 5 }), null);
  assert.equal(estimatedRIR({ ...effortInput("3") }), 2);
  assert.match(
    effortLabel({ effort: 3, effortScale: 5 }),
    /previous definition/,
  );
});
test("one-set, empty, warmup-only, changed/deleted sets and missing rest stay honest", () => {
  assert.equal(summarizeSession([]).finalStrengthRetention, null);
  assert.equal(
    summarizeSession(rows().slice(0, 1)).finalStrengthRetention,
    null,
  );
  assert.equal(
    summarizeSession(rows().map((r) => ({ ...r, setType: "warmUp" })))
      .eligibleSetCount,
    0,
  );
  const r = rows();
  const before = structuredClone(r);
  summarizeSession(r);
  assert.deepEqual(r, before);
  r[2].effort = null;
  assert.equal(summarizeSession(r).finalStrengthRetention, null);
  r.pop();
  assert.equal(summarizeSession(r).finalAdjustedE1RM, 247);
});
test("retention can exceed 100, single rep at failure uses weight, units normalize", () => {
  const r = rows();
  r[1].weight = 220;
  assert.ok(summarizeSession(r).points[1].strengthRetention > 100);
  r[0].reps = 1;
  r[0].effort = 5;
  assert.equal(summarizeSession(r).points[0].estimated1RM, 195);
  assert.equal(summarizeSession(r).points[0].adjustedEstimated1RM, 195);
  const kg = rows().map((s) => ({
    ...s,
    weight: convertWeight(s.weight, "lb", "kg"),
    weightUnit: "kg",
  }));
  near(summarizeSession(kg).totalVolume, 4095);
  near(
    summarizeSession(kg, { weightUnit: "kg" }).startingAdjustedE1RM,
    convertWeight(253.5, "lb", "kg"),
  );
});
test("mixed exercises/sessions, duplicate IDs and known setup changes cannot silently contaminate comparisons", () => {
  const r = rows();
  r[1].sessionID = "other";
  assert.throws(() => summarizeSession(r));
  r[1] = structuredClone(r[0]);
  assert.throws(() => summarizeSession(r));
  const different = rows();
  different[1].setupKey = "other";
  assert.ok(
    summarizeSession(different).points[1].exclusionReasons.includes(
      "different-setup",
    ),
  );
});
test("rest uses persisted events after suspension, estimates are explicit, batch/long/interrupted timing unavailable", () => {
  const p = {
    completedAt: "2026-12-07T18:00:00Z",
    timestamp: "2026-12-07T18:00:00Z",
  };
  assert.deepEqual(restBefore(p, { setStartedAt: "2026-12-07T18:02:00Z" }), {
    restSeconds: 120,
    restSource: "measured",
    restReason: "Completion to next start",
  });
  assert.equal(
    restBefore(p, { completedAt: "2026-12-07T18:03:00Z" }).restSource,
    "estimated",
  );
  assert.equal(
    restBefore(p, { timestamp: "2026-12-07T18:00:00.001Z" }).restSeconds,
    null,
  );
  assert.equal(
    restBefore(p, { setStartedAt: "2026-12-08T18:00:00Z" }).restSeconds,
    null,
  );
  assert.equal(
    restBefore(p, {
      setStartedAt: "2026-12-07T18:02:00Z",
      qualityFlags: ["interrupted"],
    }).restSeconds,
    null,
  );
  assert.equal(restBefore(null, {}).restSeconds, null);
  assert.throws(() =>
    validateSetMetadata({ restSeconds: 0, restSource: "unavailable" }),
  );
  assert.throws(() =>
    validateSetMetadata({
      setStartedAt: "2026-12-07T18:02:00Z",
      completedAt: "2026-12-07T18:00:00Z",
    }),
  );
  assert.throws(() =>
    validateSetMetadata({ effortModel: "rir-v1", effortScale: 10 }),
  );
});
