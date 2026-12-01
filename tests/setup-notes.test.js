import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { freshState, validateState } from "../js/store.js";
import { setupNotesFor, saveSetupNotes } from "../js/exercise-settings.js";
import { mergeDocuments } from "../js/sync.js";
import { cloudServices } from "../js/cloud-services.js";
import { recommendationPayload } from "../js/recommendations.js";
import { routinePayload } from "../js/ai-routines.js";
const exercises = JSON.parse(
  readFileSync(new URL("../data/exercises.json", import.meta.url)),
);
const templates = JSON.parse(
  readFileSync(new URL("../data/templates.json", import.meta.url)),
);
test("setup notes belong to journals, never built-in or shared exercise metadata", () => {
  assert.ok(exercises.every((e) => e.setupNotes === ""));
  const a = freshState(),
    b = freshState(),
    name = exercises[0].name;
  saveSetupNotes(a, name, "Seat 4, pin 2");
  assert.equal(setupNotesFor(a, name), "Seat 4, pin 2");
  assert.equal(setupNotesFor(b, name), "");
  validateState(JSON.parse(JSON.stringify(a)), exercises, templates);
  a.customExercises = [
    { name: "Mine", setupNotes: "My old note" },
    { name: "Shared", source: "master", setupNotes: "Someone else note" },
  ];
  assert.equal(setupNotesFor(a, "Mine"), "My old note");
  assert.equal(setupNotesFor(a, "Shared"), "");
  saveSetupNotes(a, "Mine", "");
  assert.equal(setupNotesFor(a, "Mine"), "");
});
test("setup-note changes merge separately by exercise and same-note conflicts remain explicit", () => {
  const base = freshState(),
    ours = freshState(),
    theirs = freshState();
  saveSetupNotes(ours, exercises[0].name, "Seat 3");
  saveSetupNotes(theirs, exercises[1].name, "Cable high");
  const m = mergeDocuments(base, ours, theirs);
  assert.equal(m.data.exerciseSettings.length, 2);
  assert.deepEqual(m.conflicts, []);
  const original = structuredClone(ours),
    other = structuredClone(ours);
  saveSetupNotes(ours, exercises[0].name, "Seat 5");
  saveSetupNotes(other, exercises[0].name, "Seat 8");
  assert.ok(
    mergeDocuments(original, ours, other).conflicts.includes(
      "exerciseSettings/" + exercises[0].name,
    ),
  );
});
test("library requests and both AI payloads omit private machine setup", async () => {
  let submitted;
  const client = {
    from: () => ({
      insert: async (row) => {
        submitted = row;
        return { data: null, error: null };
      },
    }),
  };
  const c = cloudServices({ client: () => client, owner: () => "tester" });
  await c.submitExerciseRequest({
    name: "Test movement",
    setupNotes: "PRIVATE SEAT 4",
    description: "General movement description.",
  });
  assert.equal(submitted.notes, "General movement description.");
  assert.ok(!JSON.stringify(submitted).includes("PRIVATE"));
  const state = freshState();
  saveSetupNotes(state, exercises[0].name, "PRIVATE SEAT 4");
  const session = {
    sessionID: "s",
    templateName: "Test",
    startedAt: "2026-11-30T10:00:00Z",
  };
  state.sessions.push(session);
  assert.ok(
    !JSON.stringify(
      recommendationPayload(state, exercises[0], session),
    ).includes("PRIVATE"),
  );
  assert.ok(
    !JSON.stringify(
      routinePayload({ frequency: 1, goals: ["General fitness"] }, [
        { ...exercises[0], setupNotes: "PRIVATE" },
      ]),
    ).includes("PRIVATE"),
  );
});
