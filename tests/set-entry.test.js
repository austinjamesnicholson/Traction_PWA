import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setEntry, setTypeSymbol } from "../js/views/set-entry.js";
import { hub, bindHub } from "../js/views/hub.js";
import { freshState } from "../js/store.js";
import { newDraft, commitExerciseSets } from "../js/exercise-log.js";
import { saveRecommendation } from "../js/recommendations.js";
const exercises = JSON.parse(
    readFileSync(new URL("../data/exercises.json", import.meta.url)),
  ),
  e = exercises[0];
const session = {
  sessionID: "s",
  templateName: "Austin Push",
  startedAt: "2026-12-08T10:00:00Z",
  endedAt: null,
};
test("SVG symbols map to set types and dot groups preserve legacy values, labels and safe text", () => {
  for (const [type, file] of [
    ["warmUp", "warmup"],
    ["working", "working"],
    ["dropSet", "dropset"],
  ])
    assert.ok(setTypeSymbol(type).includes(`/sets/${file}.svg`));
  const a = setEntry(
      {
        ...newDraft(),
        id: "a",
        notes: "<script>alert(1)</script>",
        setType: "dropSet",
      },
      0,
      "Unsaved",
    ),
    b = setEntry({ ...newDraft(), id: "b" }, 1, "Saved");
  assert.ok(a.includes('name="effort-a"'));
  assert.ok(b.includes('name="effort-b"'));
  assert.equal((a.match(/type="radio"/g) || []).length, 5);
  assert.ok(a.includes("&lt;script&gt;"));
  assert.ok(a.includes('data-set-type="warmUp"'));
  assert.ok(a.includes('aria-label="Remove set 1"'));
  const old = setEntry(
    { ...newDraft(), effort: 8, effortScale: 10 },
    0,
    "Saved",
  );
  assert.ok(old.includes("Keep 8/10 (legacy)"));
  assert.ok(old.includes('value="legacy:10:8" checked'));
});
test("type picker and effort radio handlers update drafts and retain saved order", () => {
  const state = freshState();
  state.sessions = [session];
  const row = { ...newDraft(), weight: 50, reps: 8 };
  const status = { textContent: "", classList: { toggle() {} } },
    container = {
      dataset: { row: row.id },
      querySelector: (q) => (q === "[data-state]" ? status : null),
    };
  const input = {
      name: `effort-${row.id}`,
      value: "5",
      closest: () => container,
    },
    type = { dataset: { setType: "dropSet" }, closest: () => container };
  const rows = {
    innerHTML: "",
    querySelectorAll: (q) =>
      q === "input, select" ? [input] : q === "[data-set-type]" ? [type] : [],
    querySelector: () => ({ focus() {} }),
  };
  const nodes = {
    "#set-rows": rows,
    "#draft-status": {},
    "#set-error": {},
    "#add-set": {},
    "#sets-form": {},
    "#discard": {},
  };
  const context = {
    store: { state, update: (fn) => fn(state) },
    rows: [row],
    draftKey: `s|${e.name}`,
    exercises,
    cloud: { account: null },
    render() {},
  };
  const previous = globalThis.document;
  globalThis.document = { querySelector: (q) => nodes[q] || null };
  try {
    bindHub(context, "s", e.name);
    input.oninput();
    assert.equal(row.effort, 5);
    assert.equal(row.effortScale, 5);
    type.onclick();
    assert.equal(row.setType, "dropSet");
    assert.equal(state.drafts[context.draftKey][0].setType, "dropSet");
    commitExerciseSets(state, "s", e.name, context.rows);
    assert.equal(state.sets[0].setType, "dropSet");
    assert.equal(state.sets[0].effortScale, 5);
  } finally {
    globalThis.document = previous;
  }
});
test("exercise screen retains saved guidance, setup, previous sets and explicit save actions", () => {
  const s = freshState();
  s.sessions = [session];
  saveRecommendation(s, {
    id: "r",
    sessionID: "s",
    exerciseName: e.name,
    generatedAt: session.startedAt,
    fingerprint: "x",
    result: {
      headline: "Retained guidance",
      summary: "Summary",
      sessionSuggestion: "Review",
      sets: [
        { setType: "working", weight: 50, unit: "lb", repsMin: 8, repsMax: 10 },
      ],
    },
  });
  const html = hub(
    { store: { state: s }, exercises, cloud: { account: { id: "test" } } },
    "s",
    e.name,
  );
  assert.match(html, /class="exercise-guidance" open/);
  assert.ok(html.includes("Retained guidance"));
  assert.ok(html.includes('id="setup-notes-form"'));
  assert.ok(html.includes('id="sets-form"'));
  assert.ok(html.includes("Save sets"));
});

test("footer uses the right SVG shapes and navigation icons inherit active text color", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const page of ["dashboard", "workouts", "routines", "history"]) {
    const link = html.match(
      new RegExp(`<a[^>]+data-page="${page}"[^>]*>([\\s\\S]*?)<\\/a\\s*>`),
    );
    assert.ok(link, `Missing ${page} link`);
    assert.ok(link[1].includes("currentColor"));
    assert.ok(link[1].includes("<svg"));
    assert.ok(!link[1].includes("<img"));
  }
  const workout = readFileSync(
      new URL("../icons/nav-workout.svg", import.meta.url),
      "utf8",
    ),
    history = readFileSync(
      new URL("../icons/nav-history.svg", import.meta.url),
      "utf8",
    );
  assert.ok(workout.includes('id="path12-7"'));
  assert.ok(history.includes('id="path9"'));
});
test("header uses the reference lockup with all gradient dependencies included", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8"),
    logo = readFileSync(
      new URL("../icons/brand-lockup.svg", import.meta.url),
      "utf8",
    );
  assert.equal((html.match(/class="brand-lockup"/g) || []).length, 2);
  assert.ok(!html.includes('class="brand-mark"'));
  assert.ok(logo.includes('id="g2"'));
  assert.ok(logo.includes('id="g3"'));
  const ids = new Set([...logo.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  for (const m of logo.matchAll(/url\(#([^)]*)\)/g))
    assert.ok(ids.has(m[1]), `Missing gradient ${m[1]}`);
  assert.ok(!logo.includes("<script"));
});
