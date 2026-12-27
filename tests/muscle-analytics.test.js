import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculateHSE, calculateInitialFatigue } from "../js/HSE-calculation.js";
import { summarizeMuscles, calculateRemainingFatigue, muscleFatigueHistory } from "../js/analytics/muscle-analytics.js";
import { MUSCLE_CONFIG, DAY, HOUR } from "../js/analytics/muscle-config.js";
import { muscleTargets } from "../js/analytics/muscle-involvement.js";
import { recentVolume } from "../js/model.js";
import { muscleAnalyticsPage } from "../js/views/muscle-analytics.js";
import { freshState } from "../js/store.js";
import { refreshTesterFixture } from "../scripts/tester-fixture.mjs";

const at = Date.parse("2026-12-25T18:00:00Z");
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
const catalog = JSON.parse(readFileSync(new URL("../data/exercises.json", import.meta.url)));
const templates = JSON.parse(readFileSync(new URL("../data/templates.json", import.meta.url)));
const synthetic = [
  { id: "incline", name: "Incline", majorMuscle: "Chest", minorMuscle: "Triceps; Front Delts" },
  { id: "fly", name: "Fly", majorMuscle: "Pecs", minorMuscle: "" },
  { id: "dips", name: "Dips", majorMuscle: "Pecs", minorMuscle: "Triceps, Front Delts" },
  { id: "pressdown", name: "Pressdown", majorMuscle: "Triceps", minorMuscle: "" },
];
let nextID = 0;
function set(exercise = synthetic[0], effort = 4, time = at, overrides = {}) {
  return {
    setID: "test-" + nextID++, sessionID: "sample", exerciseID: exercise.id,
    exerciseName: exercise.name, weight: 40, reps: 8, setType: "working",
    effort, effortScale: 5, effortModel: "rir-v1",
    timestamp: new Date(time).toISOString(), completedAt: new Date(time).toISOString(),
    ...overrides,
  };
}
const row = (summary, id) => summary.muscles.find(muscle => muscle.muscleId === id);
function reference(exercises) {
  return [4, 3, 5, 4].flatMap((effort, index) =>
    Array.from({ length: 3 }, () => set(exercises[index], effort)));
}

test("document reference HSE and fatigue totals preserve direct and indirect contributions", () => {
  const raw = reference(synthetic);
  const original = structuredClone(raw);
  const summary = summarizeMuscles(raw, synthetic, { at });
  for (const [id, direct, indirect, hse, fatigue] of [
    ["pecs", 8.55, 0, 8.55, 9.3],
    ["triceps", 3, 3, 6, 6.6],
    ["front delts", 0, 3, 3, 3.6],
  ]) {
    const muscle = row(summary, id);
    close(muscle.exposure.directHSE, direct);
    close(muscle.exposure.indirectHSE, indirect);
    close(muscle.exposure.totalHSE, hse);
    close(muscle.exposure.initialFatigue, fatigue);
    close(muscle.recovery.remainingFatigue, fatigue);
    assert.equal(muscle.exposure.effortCoverage, 1);
  }
  assert.deepEqual(raw, original);
});

test("actual exercise catalog includes front delts in Cable Chest Fly", () => {
  const exercises = ["Dumbbell Incline Bench Press", "Cable Chest Fly", "Dips (Chest-Focused)", "Cable Triceps Pressdown"]
    .map(name => catalog.find(exercise => exercise.name === name));
  const summary = summarizeMuscles(reference(exercises), catalog, { at });
  close(row(summary, "front delts").exposure.totalHSE, 4.275);
  close(row(summary, "front delts").recovery.remainingFatigue, 4.65);
  close(row(summary, "pecs").exposure.totalHSE, 8.55);
});

test("near failure and failure have identical HSE and different modeled fatigue", () => {
  assert.equal(calculateHSE(set(synthetic[0], 4), "primary"), 1);
  assert.equal(calculateHSE(set(synthetic[0], 5), "primary"), 1);
  assert.equal(calculateInitialFatigue(set(synthetic[0], 4), "primary", synthetic[0]), 1);
  assert.equal(calculateInitialFatigue(set(synthetic[0], 5), "primary", synthetic[0]), 1.4);
  close(calculateInitialFatigue(set(synthetic[0], 5), "secondary", { ...synthetic[0], fatigueCoefficient: 1.2 }), 0.84);
});

test("missing effort, legacy definitions, and flagged working sets remain unknown", () => {
  const sets = [
    set(synthetic[0], 4), set(synthetic[0], 3), set(synthetic[0], null),
  ];
  const result = row(summarizeMuscles(sets, synthetic, { at }), "pecs");
  close(result.exposure.fractionalSets, 3);
  close(result.exposure.totalHSE, 1.85);
  close(result.exposure.initialFatigue, 1.7);
  close(result.exposure.effortCoverage, 2 / 3);
  assert.equal(result.exposure.isIncomplete, true);
  assert.equal(result.recovery.unknownContributionCount, 1);
  const unknown = [
    set(synthetic[0], 5, at, { effortModel: null }),
    set(synthetic[0], 5, at, { effortScale: 6 }),
    set(synthetic[0], 5, at, { effortScale: 10 }),
    set(synthetic[0], 5, at, { qualityFlags: ["pain"] }),
  ];
  const allUnknown = row(summarizeMuscles(unknown, synthetic, { at }), "pecs");
  assert.equal(allUnknown.exposure.totalHSE, null);
  assert.equal(allUnknown.exposure.effortCoverage, 0);
  assert.equal(allUnknown.exposure.legacyEffortCount, 3);
  assert.equal(allUnknown.recovery.remainingFatigue, null);
  assert.equal(allUnknown.recovery.isIncomplete, true);
});

test("warmups, dropsets, and unknown types remain separate from working HSE", () => {
  const raw = [
    set(synthetic[0], 5, at, { setType: "warmUp" }),
    set(synthetic[0], 5, at, { setType: "dropSet" }),
    set(synthetic[0], 5, at, { setType: undefined }),
    set(synthetic[0], 1, at, { weight: 0 }),
  ];
  const muscle = row(summarizeMuscles(raw, synthetic, { at }), "pecs");
  assert.equal(muscle.exposure.fractionalSets, 4);
  assert.equal(muscle.exposure.workingFractionalSets, 1);
  assert.equal(muscle.exposure.totalHSE, 0);
  assert.equal(muscle.exposure.effortCoverage, 1);
  assert.equal(muscle.exposure.dropSetCount, 1);
  assert.equal(muscle.exposure.unknownTypeCount, 1);
  assert.equal(muscle.recovery.remainingFatigue, 0.1);
  assert.equal(muscle.recovery.unknownContributionCount, 2);
  const warmup = row(summarizeMuscles(raw.slice(0, 1), synthetic, { at }), "pecs");
  assert.equal(warmup.exposure.totalHSE, 0);
  assert.equal(warmup.recovery.remainingFatigue, 0);
  assert.equal(warmup.recovery.isIncomplete, false);
});

test("reference recovery decay and accumulation match the proposal", () => {
  for (const [hours, expected] of [[0, 9.3], [18, 4.65], [36, 2.325], [54, 1.1625], [72, 0.58125]]) {
    close(calculateRemainingFatigue({ initialFatigue: 9.3, timestamp: at, halfLife: 18, now: at + hours * HOUR }), expected);
  }
  assert.equal(calculateRemainingFatigue({ initialFatigue: 2, timestamp: at + 1, halfLife: 18, now: at }), null);
  assert.equal(calculateRemainingFatigue({ initialFatigue: 2, timestamp: null, halfLife: 18, now: at }), null);
  assert.equal(calculateRemainingFatigue({ initialFatigue: 2, timestamp: at, halfLife: 0, now: at }), null);
  const raw = [
    ...Array.from({ length: 8 }, () => set(synthetic[0], 4, at)),
    ...Array.from({ length: 2 }, () => set(synthetic[0], 5, at + 48 * HOUR)),
  ];
  const recovery = hours => row(summarizeMuscles(raw, synthetic, { at: at + hours * HOUR }), "pecs").recovery.remainingFatigue;
  close(recovery(24), 8 * 2 ** (-24 / 18));
  close(recovery(48), 8 * 2 ** (-48 / 18) + 2.8);
  close(recovery(96), (8 * 2 ** (-48 / 18) + 2.8) * 2 ** (-48 / 18));
});

test("windows use exact elapsed hours, completion is preferred, and recovery is independent", () => {
  const dst = Date.parse("2026-03-15T09:00:00-06:00");
  const boundary = dst - 7 * DAY;
  const raw = [
    set(synthetic[0], 4, boundary, { timestamp: new Date(boundary - HOUR).toISOString() }),
    set(synthetic[0], 4, boundary - 1),
    set(synthetic[0], 4, dst - HOUR, { completedAt: null }),
    set(synthetic[0], 4, dst + 1),
    set(synthetic[0], 4, dst, { completedAt: null, timestamp: null }),
  ];
  const week = summarizeMuscles(raw, synthetic, { at: dst, windowDays: 7 });
  const day = summarizeMuscles(raw, synthetic, { at: dst, windowDays: 1 });
  assert.equal(row(week, "pecs").exposure.totalHSE, 2);
  assert.equal(row(day, "pecs").exposure.totalHSE, 1);
  assert.equal(row(week, "pecs").recovery.remainingFatigue, row(day, "pecs").recovery.remainingFatigue);
  assert.equal(row(week, "pecs").recovery.estimatedTimestampCount, 1);
  assert.equal(row(week, "pecs").recovery.missingTimestampCount, 1);
  assert.equal(week.dataQuality.afterEvaluationCount, 1);
  assert.equal(week.dataQuality.invalidTimestampCount, 1);
  assert.equal(recentVolume({ sets: raw.filter(set => set.timestamp) }, synthetic, new Date(dst)).find(v => v.muscle === "Pecs").total, 2);
});

test("muscle IDs deduplicate aliases, retain specific roles, and cover new muscles", () => {
  const targets = muscleTargets({ majorMuscle: "Chest; Upper Chest; Pecs", minorMuscle: "Chest; Triceps; Triceps" });
  assert.deepEqual(targets.map(t => [t.id, t.role]), [["pecs", "primary"], ["triceps", "secondary"]]);
  assert.deepEqual(muscleTargets({ majorMuscle: "Shoulders; Front Delts", minorMuscle: "Rotator Cuff" }).map(t => t.id), ["front delts", "rotator cuff"]);
  const exercise = { id: "new", name: "New", majorMuscle: "Hip Abductors", minorMuscle: "Glutes" };
  const summary = summarizeMuscles([set(exercise)], [exercise], { at, profile: "differentiated" });
  assert.equal(row(summary, "hip abductors").recovery.halfLifeHours, MUSCLE_CONFIG.defaultRecoveryHalfLife);
  assert.equal(row(summary, "glutes").recovery.halfLifeHours, 21);
});

test("history reconstructs load before its range and edited/deleted sets recalculate", () => {
  const raw = [set(synthetic[0], 4, at - 36 * HOUR)];
  const options = { at, exposureStart: at - DAY, exposureEnd: at, steps: 4 };
  const history = muscleFatigueHistory(raw, synthetic, "pecs", options);
  close(history[0].value, 2 ** (-12 / 18));
  close(history.at(-1).value, 0.25);
  assert.equal(row(summarizeMuscles(raw, synthetic, options), "pecs").exposure.totalHSE, 0);
  const edited = [{ ...raw[0], effort: 5 }];
  close(row(summarizeMuscles(edited, synthetic, options), "pecs").recovery.remainingFatigue, 0.35);
  assert.equal(summarizeMuscles([], synthetic, options).muscles.length, 0);
  assert.throws(() => summarizeMuscles([raw[0], raw[0]], synthetic, options), /Duplicate/);
});

test("muscle analytics view and local tester fixture provide current-model examples", () => {
  const clock = "2026-12-25T18:00:00Z";
  const fixture = refreshTesterFixture(freshState(), catalog, templates, { clock });
  const examples = fixture.sets.filter(set => set.sessionID === "tester-muscle-analytics-v1");
  assert.equal(examples.length, 6);
  const chest = row(summarizeMuscles(examples, catalog, { at }), "pecs");
  close(chest.exposure.totalHSE, 3.35);
  assert.equal(chest.exposure.dropSetCount, 1);
  assert.ok(chest.recovery.remainingFatigue > 0);
  assert.equal(chest.recovery.estimatedTimestampCount, 0);
  assert.deepEqual(refreshTesterFixture(fixture, catalog, templates, { clock }), fixture);
  const now = Date.now() - HOUR;
  const ctx = { store: { state: { sets: [set(synthetic[0], 4, now), set(synthetic[0], null, now)] } }, exercises: synthetic };
  const page = muscleAnalyticsPage(ctx);
  assert.match(page, /Hard set equivalents/);
  assert.match(page, /Partial data/);
  assert.match(page, /Estimated fatigue history/);
  assert.match(page, /50% usable effort/);
  assert.match(page, /data-muscle="pecs"/);
  ctx.muscleAnalyticsView.metric = "fatigue";
  assert.match(muscleAnalyticsPage(ctx), /As of now/);
});
