import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  calendarDays,
  weekView,
  validWeekView,
  flexibleWeek,
  routineSchedule,
  setScheduleDay,
  nextFlexibleWorkout,
  todayPlan,
} from "../js/schedule.js";
import {
  createRoutine,
  validateRoutines,
  removeWorkout,
  copyRoutine,
  listRoutines,
  listTemplates,
  addExercise,
} from "../js/routines.js";
import { freshState, validateState } from "../js/store.js";
import { mergeDocuments, cloudDocument } from "../js/sync.js";
import { dashboard } from "../js/views/dashboard.js";
import {
  weekSettingsMarkup,
  bindWeekSettings,
} from "../js/views/week-settings.js";
import { scheduleMarkup, bindSchedule } from "../js/views/routine-schedule.js";
import { refreshTesterFixture } from "../scripts/tester-fixture.mjs";
const ex = JSON.parse(
    readFileSync(new URL("../data/exercises.json", import.meta.url)),
  ),
  templates = JSON.parse(
    readFileSync(new URL("../data/templates.json", import.meta.url)),
  );
const stamp = new Date(2026, 11, 11, 12),
  dates = (rows) =>
    rows.map((d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-"));
function routine() {
  const r = createRoutine("ppl", 3);
  r.workouts.forEach((w) => addExercise(w, ex[0].name));
  return r;
}
function completed(r, index, mode = "flexible", day = 10) {
  return {
    sessionID: "done-" + index + "-" + day,
    routineID: r.id,
    templateID: r.workouts[index].id,
    templateName: r.workouts[index].name,
    startedAt: new Date(2026, 11, day, 10).toISOString(),
    endedAt: new Date(2026, 11, day, 11).toISOString(),
    scheduleMode: mode,
  };
}
test("rolling weeks center today; fixed weeks default to Sunday and support all starting weekdays", () => {
  assert.equal(
    calendarDays(undefined, stamp)[3].toDateString(),
    stamp.toDateString(),
  );
  assert.equal(weekView({}).mode, "rolling");
  assert.deepEqual(dates(calendarDays({ mode: "fixed", startDay: 0 }, stamp)), [
    "2026-12-6",
    "2026-12-7",
    "2026-12-8",
    "2026-12-9",
    "2026-12-10",
    "2026-12-11",
    "2026-12-12",
  ]);
  for (let day = 0; day < 7; day++) {
    const rows = calendarDays({ mode: "fixed", startDay: day }, stamp);
    assert.equal(rows[0].getDay(), day);
    assert.ok(rows.some((d) => d.toDateString() === stamp.toDateString()));
  }
});
test("calendar handles year/leap/DST boundaries using local dates without duplicate days", () => {
  assert.deepEqual(
    dates(
      calendarDays({ mode: "fixed", startDay: 0 }, new Date(2027, 0, 1, 12)),
    ).slice(0, 2),
    ["2026-12-27", "2026-12-28"],
  );
  for (const d of [
    new Date(2028, 1, 29, 12),
    new Date(2026, 2, 8, 12),
    new Date(2026, 10, 1, 12),
  ]) {
    const days = calendarDays({ mode: "rolling", startDay: 0 }, d);
    assert.equal(new Set(dates(days)).size, 7);
    assert.equal(days[3].toDateString(), d.toDateString());
  }
  assert.equal(validWeekView({ mode: "fixed", startDay: 7 }), false);
  assert.equal(
    validWeekView({ mode: "fixed", startDay: 0, extra: true }),
    false,
  );
});
test("flexible rotation advances only on completed non-fixed sessions and wraps in routine order", () => {
  const r = routine(),
    logs = [completed(r, 0)];
  assert.equal(nextFlexibleWorkout(r, [], stamp).id, r.workouts[0].id);
  assert.equal(nextFlexibleWorkout(r, logs, stamp).id, r.workouts[1].id);
  logs.push(completed(r, 2, "fixed", 11));
  assert.equal(nextFlexibleWorkout(r, logs, stamp).id, r.workouts[1].id);
  logs.push({ ...completed(r, 1, "flexible", 11), endedAt: null });
  assert.equal(nextFlexibleWorkout(r, logs, stamp).id, r.workouts[1].id);
  logs.push(completed(r, 2, "manual", 11));
  assert.equal(nextFlexibleWorkout(r, logs, stamp).id, r.workouts[0].id);
  assert.equal(
    nextFlexibleWorkout(r, [completed({ ...r, id: "other" }, 2)], stamp).id,
    r.workouts[0].id,
  );
});
test("fixed weekdays override the rotation, rest has no suggestion, legacy routines remain flexible", () => {
  const r = routine(),
    friday = (stamp.getDay() + 6) % 7;
  setScheduleDay(r, friday, "fixed", r.workouts[2].id);
  assert.equal(todayPlan(r, [], stamp).workout.id, r.workouts[2].id);
  setScheduleDay(r, friday, "rest");
  assert.equal(todayPlan(r, [], stamp).workout, null);
  delete r.weeklySchedule;
  assert.deepEqual(routineSchedule(r), flexibleWeek());
  assert.equal(
    todayPlan(r, [completed(r, 0)], stamp).workout.id,
    r.workouts[1].id,
  );
});
test("repeated fixed workouts are valid; deleting a referenced workout safely returns that day to flexible; copies remap IDs", () => {
  const r = routine();
  setScheduleDay(r, 0, "fixed", r.workouts[1].id);
  setScheduleDay(r, 2, "fixed", r.workouts[1].id);
  validateRoutines([r], ex);
  const copy = copyRoutine(
    listRoutines({ customRoutines: [r] })[0],
    listTemplates({ customRoutines: [r] }, templates),
  );
  validateRoutines([copy], ex);
  assert.notEqual(copy.weeklySchedule[0].workoutID, r.workouts[1].id);
  assert.equal(copy.weeklySchedule[0].workoutID, copy.workouts[1].id);
  removeWorkout(r, r.workouts[1].id);
  assert.equal(r.weeklySchedule[0].mode, "flexible");
  validateRoutines([r], ex);
  assert.throws(() => setScheduleDay(r, 1, "fixed", "unknown"));
  r.weeklySchedule.pop();
  assert.throws(() => validateRoutines([r], ex));
});
test("calendar and schedules round trip through private cloud documents, merges and validation", () => {
  const base = freshState(),
    local = structuredClone(base),
    remote = structuredClone(base);
  local.profile.weekView = { mode: "fixed", startDay: 1 };
  remote.profile.firstName = "Test";
  const m = mergeDocuments(base, local, remote);
  assert.equal(m.conflicts.length, 0);
  assert.equal(m.data.profile.weekView.startDay, 1);
  assert.equal(m.data.profile.firstName, "Test");
  m.data.customRoutines = [routine()];
  m.data.routine = m.data.customRoutines[0].id;
  validateState(cloudDocument(m.data), ex, templates);
  m.data.profile.weekView.startDay = 10;
  assert.throws(() => validateState(m.data, ex, templates));
});
test("week settings remain in Settings, retain the starting weekday when rolling, and guard account changes", () => {
  const state = freshState(),
    ctx = {
      store: { state, update: (fn) => fn(state) },
      cloud: { account: { id: "tester" } },
      render() {},
    },
    mode = { value: "fixed" },
    startDay = { value: "1", disabled: false },
    form = { elements: { mode, startDay } };
  const old = globalThis.document;
  globalThis.document = {
    getElementById: () => form,
    querySelector: () => ({
      textContent: "",
      classList: { add() {}, remove() {} },
    }),
  };
  try {
    bindWeekSettings(ctx);
    form.onsubmit({ preventDefault() {} });
    assert.deepEqual(state.profile.weekView, { mode: "fixed", startDay: 1 });
    mode.value = "rolling";
    mode.onchange();
    assert.equal(startDay.disabled, true);
    ctx.cloud.account.id = "other";
    mode.value = "fixed";
    startDay.value = "6";
    form.onsubmit({ preventDefault() {} });
    assert.equal(state.profile.weekView.startDay, 1);
  } finally {
    globalThis.document = old;
  }
  assert.match(weekSettingsMarkup({}), /today in the center/);
  assert.doesNotMatch(
    dashboard({ store: { state: freshState() }, exercises: ex }),
    /Week settings/,
  );
});
test("schedule controls persist explicit per-day changes and show all three modes", () => {
  const r = routine(),
    mode = { dataset: { scheduleMode: "0" }, value: "rest" },
    old = globalThis.document;
  let saved = 0;
  globalThis.document = {
    querySelectorAll: (q) => (q === "[data-schedule-mode]" ? [mode] : []),
  };
  try {
    bindSchedule(r, (fn) => {
      fn();
      saved++;
    });
    mode.onchange();
    assert.equal(saved, 1);
    assert.equal(r.weeklySchedule[0].mode, "rest");
  } finally {
    globalThis.document = old;
  }
  const html = scheduleMarkup(r, true);
  assert.match(html, /Flexible/);
  assert.match(html, /Fixed/);
  assert.match(html, /Rest/);
  assert.match(html, /Sunday/);
});
test("tester examples include both calendar preferences and all scheduling modes without changing raw set values", () => {
  const s = refreshTesterFixture(freshState(), ex, templates),
    r = s.customRoutines.find((r) => r.id === "routine-tester-demo");
  assert.ok(r.workouts.length >= 2);
  assert.deepEqual(
    new Set(r.weeklySchedule.map((d) => d.mode)),
    new Set(["flexible", "fixed", "rest"]),
  );
  assert.deepEqual(
    new Set(s.sessions.map((s) => s.scheduleMode)),
    new Set(["flexible", "fixed", "manual"]),
  );
  assert.equal(s.profile.weekView.startDay, 0);
  assert.deepEqual(refreshTesterFixture(s, ex, templates), s);
});
