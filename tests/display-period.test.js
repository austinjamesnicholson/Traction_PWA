import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { freshState, validateState } from "../js/store.js";
import {
  createRoutine,
  addExercise,
  validateRoutines,
  copyRoutine,
  listRoutines,
  listTemplates,
} from "../js/routines.js";
import {
  recordRoutineStart,
  routineStart,
  routinePeriod,
  plannedEnd,
} from "../js/routine-period.js";
import {
  weightText,
  toPounds,
  inputWeight,
  readWeight,
  validateDisplaySettings,
} from "../js/display-settings.js";
import { setEntry } from "../js/views/set-entry.js";
import { guidanceTable } from "../js/views/guidance-table.js";
import { dashboard } from "../js/views/dashboard.js";
import {
  chartSettingsMarkup,
  bindChartSettings,
} from "../js/views/chart-settings.js";
import { strengthHistory } from "../js/charts/strength-history.js";
import { exampleChartSets } from "../js/chart-example.js";
import { routinePayload, generatedRoutine } from "../js/ai-routines.js";
import * as spec from "../supabase/functions/routine-generator/spec.js";
import { refreshTesterFixture } from "../scripts/tester-fixture.mjs";
const exercises = JSON.parse(
  readFileSync(new URL("../data/exercises.json", import.meta.url)),
);
const templates = JSON.parse(
  readFileSync(new URL("../data/templates.json", import.meta.url)),
);
function routine() {
  const r = createRoutine("custom", 1);
  addExercise(r.workouts[0], exercises[0].name);
  return r;
}
test("routine period includes matching sessions from first start and keeps the recorded date", () => {
  const s = freshState(),
    r = routine();
  s.customRoutines = [r];
  s.sessions = [
    { sessionID: "old", routineID: r.id, startedAt: "2026-11-01T12:00:00Z" },
    {
      sessionID: "other",
      routineID: "another",
      startedAt: "2026-12-01T12:00:00Z",
    },
  ];
  recordRoutineStart(s, r.id, "2026-12-11T12:00:00Z");
  assert.equal(r.startedAt, "2026-11-01T12:00:00Z");
  recordRoutineStart(s, r.id, "2026-12-12T12:00:00Z");
  assert.equal(r.startedAt, "2026-11-01T12:00:00Z");
  assert.deepEqual([...routinePeriod(s, r).sessionIDs], ["old"]);
  r.startedAt = "2026-12-02T12:00:00Z";
  assert.equal(routinePeriod(s, r).sessionIDs.size, 0);
  assert.equal(routineStart(r, s.sessions), r.startedAt);
  const fresh = routine();
  s.customRoutines.push(fresh);
  recordRoutineStart(s, fresh.id, "2026-12-11T12:00:00Z");
  assert.equal(fresh.startedAt, "2026-12-11T12:00:00Z");
  assert.equal(
    plannedEnd({ ...fresh, durationWeeks: 2 }, fresh.startedAt).toISOString(),
    "2026-12-25T12:00:00.000Z",
  );
});
test("routine duration validates weeks, accepts legacy routines, and copies a plan without its start date", () => {
  const r = routine();
  r.startedAt = "2026-12-01T12:00:00Z";
  r.durationWeeks = 12;
  validateRoutines([r], exercises);
  const state = { customRoutines: [r] },
    copy = copyRoutine(listRoutines(state)[0], listTemplates(state));
  assert.equal(copy.durationWeeks, 12);
  assert.equal(copy.startedAt, undefined);
  for (const v of [0, 105, 1.5, "8", null]) {
    r.durationWeeks = v;
    assert.throws(() => validateRoutines([r], exercises));
  }
  delete r.durationWeeks;
  validateRoutines([r], exercises);
});
test("one unit setting converts set entry and guidance without changing stored pounds", () => {
  const s = freshState();
  s.profile.weightUnit = "kg";
  s.sets = [
    {
      setID: "s",
      sessionID: "prior",
      exerciseName: "Press",
      timestamp: "2026-12-01T12:00:00Z",
      weight: 100,
      reps: 8,
    },
  ];
  const before = JSON.stringify(s.sets);
  assert.equal(weightText(s.sets[0], s.profile), "45.36");
  assert.ok(Math.abs(toPounds(45.359237, "kg") - 100) < 1e-8);
  assert.match(
    setEntry({ id: "row", weight: 100, reps: 8 }, 0, "Saved", undefined, "kg"),
    /Weight \(kg\).*value="45.3592"/,
  );
  const html = guidanceTable({ store: { state: s } }, "current", "Press", {
    sets: [{ weight: 110, repsMin: 8, repsMax: 10, setType: "working" }],
  });
  assert.match(html, /45.36/);
  assert.match(html, /49.9/);
  assert.match(html, /\(kg\)/);
  assert.equal(JSON.stringify(s.sets), before);
  assert.equal(inputWeight("", "kg"), "");
  assert.equal(readWeight(String(inputWeight(185, "kg")), 185, "kg"), 185);
  assert.ok(Math.abs(readWeight("50", 185, "kg") - 110.231131) < 0.000001);
  assert.equal(
    weightText({ weight: 10, weightUnit: "kg" }, { weightUnit: "kg" }),
    "10",
  );
});
test("Home omits week controls, marks completion once and colors scheduled rest days", () => {
  const s = freshState(),
    r = routine();
  r.weeklySchedule = Array.from({ length: 7 }, () => ({ mode: "rest" }));
  s.routine = r.id;
  s.customRoutines = [r];
  s.sessions = [1, 2].map((n) => ({
    sessionID: String(n),
    startedAt: new Date().toISOString(),
    endedAt: new Date().toISOString(),
    templateName: "Example",
  }));
  const html = dashboard({
    store: { state: s },
    exercises: [],
    routines: listRoutines(s),
  });
  assert.doesNotMatch(html, /Week settings|home-week-settings/);
  assert.equal((html.match(/aria-label="Workout completed"/g) || []).length, 1);
  assert.equal((html.match(/rest-day/g) || []).length, 7);
});
test("major chart controls and filters are available inside the settings popup", () => {
  const html = chartSettingsMarkup({
    weightUnit: "kg",
    chartOptions: { planes: true },
  });
  assert.match(html, /Interactive charts/);
  assert.match(html, /Example chart/);
  assert.match(html, /name="planes" checked/);
  assert.match(html, /Level of effort<\/span><input type="checkbox" role="switch"[^>]*name="dateColors"[^>]*>/);
  assert.match(html, /Workout date<\/span>/);
  assert.match(chartSettingsMarkup({ chartOptions: { dateColors: true } }), /name="dateColors" checked/);
  const exercise = strengthHistory(exampleChartSets());
  assert.match(exercise, /This routine/);
  assert.match(exercise, /All time/);
  assert.match(exercise, /Date range/);
  assert.match(exercise, /<dialog[^>]*data-chart-settings/);
  assert.match(exercise, /data-filter="from"/);
  assert.match(exercise, /data-filter="to"/);
  assert.match(exercise, /role="switch"[^>]*data-filter="dateColors"/);
  for (const option of ["lines","planes","projections","touchRotate","colorblind","dateColors"])
    assert.match(exercise, new RegExp('data-filter="' + option + '"'));
  assert.throws(() => validateDisplaySettings({ weightUnit: "stone" }));
  assert.throws(() =>
    validateDisplaySettings({ chartOptions: { planes: "yes" } }),
  );
});
test("Settings changes preview immediately and prevents writes after account switching", () => {
  const s = freshState(),
    old = globalThis.document;
  s.profile.weightUnit = "kg";
  let preview;
  const elements = {
    weightUnit: { value: "kg" },
    ...Object.fromEntries(
      ["lines", "planes", "dateLines", "datePlanes", "projections", "touchRotate", "colorblind", "dateColors"].map((k) => [
        k,
        { checked: k === "planes" },
      ]),
    ),
  };
  const form = { elements },
    ctx = {
      store: { state: s, update: (fn) => fn(s) },
      cloud: { account: { id: "tester" } },
      chartControllers: [{ setPreferences: (v) => (preview = v) }],
    };
  globalThis.document = { getElementById: () => form };
  try {
    bindChartSettings(ctx);
    form.onchange();
    assert.equal(preview.weightUnit, "kg");
    assert.equal(preview.chartOptions.planes, true);
    assert.equal(s.profile.weightUnit, "kg");
    ctx.cloud.account.id = "other";
    form.onsubmit({ preventDefault() {} });
    assert.equal(s.profile.weightUnit, "kg");
  } finally {
    globalThis.document = old;
  }
});
test("AI duration is bounded, sent for generation and retained in its editable draft", () => {
  const p = {
    frequency: 1,
    goals: ["Build muscle"],
    equipment: "Commercial gym",
    anythingElse: "",
    durationWeeks: 10,
  };
  const payload = routinePayload(p, exercises);
  assert.ok(spec.validPayload(payload));
  assert.equal(spec.modelPayload(payload).durationWeeks, 10);
  const result = {
    name: "Example",
    summary: "A steady plan.",
    durationWeeks: 10,
    workouts: [
      {
        name: "Full body",
        exerciseType: "Full Body",
        exercises: [exercises[0].name],
      },
    ],
  };
  assert.ok(spec.validRecommendation(result, payload));
  assert.equal(generatedRoutine(result, p, exercises).durationWeeks, 10);
  assert.equal(
    spec.validRecommendation({ ...result, durationWeeks: 12 }, payload),
    false,
  );
  for (const durationWeeks of [0, 105, 1.5, "8"]) {
    assert.equal(spec.validPayload({ ...payload, durationWeeks }), false);
    assert.throws(() =>
      generatedRoutine({ ...result, durationWeeks }, p, exercises),
    );
  }
  assert.ok(spec.schema(payload).required.includes("durationWeeks"));
});
test("tester fixture covers current preferences and routine dates without changing logged values", () => {
  const s = refreshTesterFixture(freshState(), exercises, templates),
    before = JSON.stringify(s.sets);
  assert.equal(s.profile.weightUnit, "lb");
  assert.equal(s.profile.chartOptions.touchRotate, true);
  const r = s.customRoutines[0];
  assert.equal(r.durationWeeks, 8);
  assert.ok(r.startedAt);
  assert.ok(routinePeriod(s, r).sessionIDs.size > 0);
  const next = refreshTesterFixture(s, exercises, templates);
  assert.equal(JSON.stringify(next.sets), before);
  assert.deepEqual(next, s);
  validateState(s, exercises, templates);
});
