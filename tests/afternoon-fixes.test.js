import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { freshState, validateState } from "../js/store.js";
import {
  listRoutines,
  listTemplates,
  createRoutine,
  saveRoutine,
  asTemplate,
} from "../js/routines.js";
import { blocksFor, replaceBlock, skipBlock } from "../js/model.js";
import { appendSessionExercise, moveSessionBlock, sessionEditDraft, saveSessionEdit } from "../js/session-editor.js";
import {
  chartPreferences,
  saveChartPreferences,
} from "../js/charts/strength-history.js";
import { initialStrengthState } from "../js/charts/strength-data.js";
import { guidanceTable } from "../js/views/guidance-table.js";
import { session, workouts } from "../js/views/workouts.js";
const ex = JSON.parse(
    readFileSync(new URL("../data/exercises.json", import.meta.url)),
  ),
  templates = JSON.parse(
    readFileSync(new URL("../data/templates.json", import.meta.url)),
  );
test("rotation defaults on and explicit choices survive chart reconstruction and reload; storage failures are harmless", () => {
  const values = new Map(),
    storage = {
      getItem: (k) => values.get(k),
      setItem: (k, v) => values.set(k, v),
    };
  assert.equal(initialStrengthState([]).touchRotate, true);
  for (const choice of [false, true]) {
    saveChartPreferences(choice, storage);
    assert.equal(
      { ...initialStrengthState([]), ...chartPreferences(storage) }.touchRotate,
      choice,
    );
  }
  assert.deepEqual(
    chartPreferences({
      getItem() {
        throw Error("blocked");
      },
    }),
    {},
  );
  assert.doesNotThrow(() =>
    saveChartPreferences(false, {
      setItem() {
        throw Error("full");
      },
    }),
  );
});
test("new accounts have no original routines or templates and can open Workouts without crashing", () => {
  const s = freshState();
  assert.equal(s.routine, "");
  assert.deepEqual(listRoutines(s), []);
  assert.deepEqual(listTemplates(s, templates), []);
  validateState(s, ex, templates);
  assert.match(
    workouts({
      store: { state: s },
      templates: [],
      routines: [],
      exercises: ex,
    }),
    /No saved routines/,
  );
});
test("workout snapshot edits reorder/add/remove independently, preserve logged data, and reject stale saves", () => {
  const state = freshState(),
    routine = createRoutine("fullbody", 1, "Private routine"),
    w = routine.workouts[0];
  w.items = ex
    .slice(0, 3)
    .map((e, i) => ({
      id: "block-test-" + i,
      title: e.name,
      subtitle: "",
      kind: "singleExercise",
      exercises: [e.name],
    }));
  saveRoutine(state, routine, ex);
  const before = structuredClone(state.customRoutines),
    template = asTemplate(w, routine);
  state.sessions.push({
    sessionID: "example",
    templateName: w.name,
    templateID: w.id,
    templateSnapshot: template,
    startedAt: "2026-12-09T18:00:00Z",
    endedAt: null,
  });
  const expected = JSON.stringify(template),
    draft = sessionEditDraft(
      state.sessions[0],
      listTemplates(state, templates),
      ex,
    );
  draft.items.reverse();
  draft.items.pop();
  draft.items.push({
    id: "added",
    title: ex[4].name,
    subtitle: "",
    kind: "singleExercise",
    exercises: [ex[4].name],
  });
  state.sets.push({
    setID: "kept",
    sessionID: "example",
    exerciseName: ex[0].name,
    weight: 10,
    reps: 8,
    notes: "Keep this",
    timestamp: "2026-12-09T18:02:00Z",
  });
  saveSessionEdit(state, "example", draft, ex, expected);
  assert.deepEqual(state.customRoutines, before);
  assert.equal(state.sets[0].notes, "Keep this");
  assert.equal(state.sessions[0].templateSnapshot.items[0].id, "block-test-2");
  validateState(state, ex, templates);
  assert.throws(
    () => saveSessionEdit(state, "example", draft, ex, expected),
    /changed elsewhere/,
  );
  const nextExpected = JSON.stringify(state.sessions[0].templateSnapshot);
  draft.items = [];
  saveSessionEdit(state, "example", draft, ex, nextExpected);
  assert.deepEqual(blocksFor(state.sessions[0].templateSnapshot, ex), []);
});
test("workout edits cannot orphan drafts or alter completed sessions", () => {
  const state = freshState(),
    t = structuredClone(templates[0]);
  state.sessions = [{ sessionID: "x", templateSnapshot: t, endedAt: null }];
  state.drafts["x|" + t.items[0].exercises[0]] = [{ weight: "20", reps: "8" }];
  const d = sessionEditDraft(state.sessions[0], templates, ex);
  d.items = [];
  assert.throws(
    () => saveSessionEdit(state, "x", d, ex, JSON.stringify(t)),
    /drafts/,
  );
  state.sessions[0].endedAt = "2026-12-09T18:00:00Z";
  assert.throws(
    () => saveSessionEdit(state, "x", d, ex, JSON.stringify(t)),
    /active/,
  );
});
test("exercise selection locks completed controls and reorders existing blocks by ID", () => {
  const state = freshState();
  const items = ex.slice(0, 3).map((exercise, index) => ({
    id: "exercise-" + index,
    title: exercise.name,
    subtitle: "",
    kind: "singleExercise",
    exercises: [exercise.name],
  }));
  const template = { ...templates[0], items };
  state.sessions = [{
    sessionID: "order",
    templateName: template.name,
    templateID: template.id,
    templateSnapshot: template,
    startedAt: "2026-12-09T18:00:00Z",
    endedAt: null,
  }];
  state.sets = [{
    setID: "saved", sessionID: "order", exerciseName: ex[0].name,
    weight: 10, reps: 8, notes: "", timestamp: "2026-12-09T18:02:00Z",
  }];
  const ctx = { store: { state }, templates, exercises: ex };
  const markup = session(ctx, "order");
  assert.match(markup, /class="block-log-link" href="#hub\/order\//);
  assert.match(markup, /id="session-add-exercise"/);
  assert.doesNotMatch(markup, /id="edit-session"/);
  assert.match(markup, /icons\/buttonReplace\.svg/);
  assert.match(markup, /icons\/buttonSkip\.svg/);
  assert.match(markup, /data-alternate="exercise-0"[^>]* disabled>/);
  assert.match(markup, /data-skip="exercise-0"[^>]* disabled>/);
  assert.doesNotMatch(markup, /data-skip="exercise-1"[^>]* disabled>/);
  assert.match(markup, /data-block-move="-1" data-block-id="exercise-0"[^>]* disabled>/);
  assert.match(markup, /data-block-move="1" data-block-id="exercise-2"[^>]* disabled>/);
  assert.equal(moveSessionBlock(state, "order", "exercise-0", -1, templates, ex), false);
  assert.equal(moveSessionBlock(state, "order", "exercise-0", 1, templates, ex), true);
  assert.deepEqual(state.sessions[0].templateSnapshot.items.map(({ id }) => id),
    ["exercise-1", "exercise-0", "exercise-2"]);
  assert.equal(template.items[0].id, "exercise-0");
  assert.equal(state.sets[0].setID, "saved");
  appendSessionExercise(state, "order", ex[3].name, templates, ex);
  assert.deepEqual(state.sessions[0].templateSnapshot.items.at(-1).exercises, [ex[3].name]);
  assert.throws(() => appendSessionExercise(state, "order", ex[3].name, templates, ex), /already/);
  replaceBlock(state, state.sessions[0], items[1], ex[4].name);
  skipBlock(state, state.sessions[0], items[2], "", "Fatigue");
  const changed = session(ctx, "order");
  assert.match(changed, /class="card block swapped"/);
  assert.match(changed, /data-reset="exercise-1"[^>]*>[^<]*<img src=".\/icons\/buttonUndoReplace\.svg"/);
  assert.match(changed, /class="card block skipped"/);
  assert.match(changed, /data-unskip="exercise-2"[^>]*>[^<]*<img src=".\/icons\/buttonUndoSkip\.svg"/);
  validateState(state, ex, templates);
});
test("first recommendation action sits inside the AI table exactly once", () => {
  const ctx = {
    store: { state: freshState() },
    cloud: { account: { id: "test" } },
  };
  const html = guidanceTable(ctx, "s", "Barbell Bench Press", null);
  assert.equal((html.match(/id="recommend"/g) || []).length, 1);
  assert.ok(html.indexOf('id="recommend"') < html.indexOf("</table>"));
  assert.match(html, /Get recommendation/);
  assert.ok(
    !guidanceTable(ctx, "s", "Barbell Bench Press", { sets: [] }).includes(
      'id="recommend"',
    ),
  );
});
