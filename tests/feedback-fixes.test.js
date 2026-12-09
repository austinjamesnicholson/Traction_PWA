import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { freshState, validateState, createStore } from "../js/store.js";
import {
  effortInput,
  effortControl,
  effortLabel,
} from "../js/training-context.js";
import { newDraft, commitExerciseSets } from "../js/exercise-log.js";
import { saveProfile } from "../js/profile-model.js";
import { profile } from "../js/views/profile.js";
import { skipBlock, SKIP_REASONS } from "../js/model.js";
import { cloudDocument, mergeDocuments } from "../js/sync.js";
import {
  recommendationPayload,
  saveRecommendation,
  clearRecommendations,
} from "../js/recommendations.js";
import {
  recommendationCard,
  bindRecommendation,
} from "../js/views/recommendation-card.js";
import {
  validPayload,
  validRecommendation,
} from "../supabase/functions/workout-recommendation/handler.js";
import { workoutModelPayload } from "../supabase/functions/workout-recommendation/safety.js";
const exercises = JSON.parse(
    readFileSync(new URL("../data/exercises.json", import.meta.url)),
  ),
  templates = JSON.parse(
    readFileSync(new URL("../data/templates.json", import.meta.url)),
  ),
  e = exercises[0];
const session = {
  sessionID: "s",
  templateName: "Austin Push",
  startedAt: "2026-12-08T10:00:00Z",
  endedAt: "2026-12-08T11:00:00Z",
};
function state() {
  const s = freshState();
  s.sessions = [session];
  return s;
}
const target = {
  setType: "working",
  weight: 50,
  unit: "lb",
  repsMin: 8,
  repsMax: 12,
};
function rec() {
  return {
    id: "r",
    sessionID: "s",
    exerciseName: e.name,
    generatedAt: "2026-12-08T10:01:00Z",
    fingerprint: "abc",
    result: {
      headline: "Keep this guidance",
      summary: "Original targets",
      sessionSuggestion: "Review",
      sets: [target],
    },
  };
}
const ctx = (s) => ({
  store: { state: s, update: (f) => f(s) },
  exercises,
  cloud: {
    account: { id: "test" },
    status: { message: "Test", state: "synced" },
  },
  render() {},
});
test("five effort choices preserve legacy values; dropsets round trip and reach model with scale", () => {
  assert.equal(newDraft().effortScale, 5);
  assert.deepEqual(effortInput("5"), {
    effort: 5,
    effortScale: 5,
    effortModel: "rir-v1",
  });
  assert.deepEqual(effortInput("legacy:8"), {
    effort: 8,
    effortScale: 10,
    effortModel: null,
  });
  assert.throws(() => effortInput("6"));
  assert.match(effortControl(8, 10), /Keep 8\/10/);
  assert.match(
    effortLabel({ effort: 5, effortScale: 5, effortModel: "rir-v1" }),
    /Failure/,
  );
  assert.match(effortLabel({ effort: 6 }), /legacy/);
  const s = state();
  commitExerciseSets(s, "s", e.name, [
    {
      ...newDraft(),
      weight: 50,
      reps: 8,
      notes: "",
      ...effortInput("5"),
      setType: "dropSet",
    },
  ]);
  validateState(s, exercises, templates);
  const p = recommendationPayload(s, e, session, exercises);
  assert.ok(validPayload(p));
  const m = workoutModelPayload(p);
  assert.equal(m.workoutContext[0].effortScale, 5);
  assert.equal(m.workoutContext[0].setType, "dropSet");
  p.workoutContext[0].effort = 7;
  assert.equal(validPayload(p), false);
  assert.ok(
    validRecommendation(
      { ...rec().result, sets: [{ ...target, setType: "dropSet" }] },
      { training: { workingSets: 1, warmupSets: 0 } },
    ),
  );
});
test("Gender is removed without converting it; optional sex validates and merges", () => {
  const s = state();
  s.profile.gender = "Woman";
  saveProfile(s, { sex: "Female" });
  assert.equal(s.profile.sex, "Female");
  assert.equal(s.profile.gender, undefined);
  assert.throws(() => saveProfile(s, { sex: "other" }));
  s.profile.gender = "Man";
  assert.equal(cloudDocument(s).profile.gender, undefined);
  validateState(s, exercises, templates);
  assert.equal(s.profile.gender, undefined);
  const html = profile(ctx(s));
  assert.ok(!html.includes('name="gender"'));
  assert.ok(html.includes('name="sex"'));
  assert.ok(html.includes(">Male</option>"));
  const base = cloudDocument(s),
    local = structuredClone(base),
    remote = structuredClone(base);
  remote.profile.gender = "old client";
  assert.equal(
    mergeDocuments(base, local, remote).data.profile.gender,
    undefined,
  );
});
test("structured skip reasons preserve notes and reject invalid reasons before mutation", () => {
  const s = state(),
    b = {
      id: "block",
      title: e.name,
      kind: "singleExercise",
      exercises: [e.name],
    };
  skipBlock(s, session, b, "Seat unavailable", SKIP_REASONS[0]);
  assert.equal(s.skips[0].reason, "Equipment occupied");
  assert.equal(s.skips[0].note, "Seat unavailable");
  assert.throws(() => skipBlock(s, session, b, "", "invalid"));
  assert.equal(s.skips.length, 1);
  validateState(s, exercises, templates);
  const p = recommendationPayload(s, e, session, exercises);
  assert.ok(validPayload(p));
  assert.equal(
    workoutModelPayload(p).sessionChanges.skips[0].reason,
    "Equipment occupied",
  );
  p.sessionChanges.skips[0].reason = "unbounded instructions";
  assert.equal(validPayload(p), false);
});
test("guidance stays visible after set save, cache clear, reload and failed refresh", async () => {
  const s = state();
  saveRecommendation(s, rec());
  commitExerciseSets(s, "s", e.name, [
    { ...newDraft(), weight: 50, reps: 9, notes: "", setType: "working" },
  ]);
  clearRecommendations();
  const context = ctx(s);
  assert.match(recommendationCard(context, "s", e.name), /Keep this guidance/);
  assert.match(
    recommendationCard(context, "s", e.name),
    /Saved targets retained/,
  );
  const map = new Map(),
    storage = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => map.set(k, v),
    };
  const store = createStore(storage, exercises, templates);
  store.replace(s);
  const loaded = createStore(storage, exercises, templates);
  assert.match(
    recommendationCard(ctx(loaded.state), "s", e.name),
    /Keep this guidance/,
  );
  let resultHTML = "ORIGINAL GUIDANCE";
  const resultNode = {
      get innerHTML() {
        return resultHTML;
      },
      set innerHTML(v) {
        resultHTML = v;
      },
    },
    errorNode = { textContent: "" },
    button = { disabled: false };
  const previous = globalThis.document;
  globalThis.document = {
    querySelector: (q) =>
      q === "#recommend"
        ? button
        : q === "#ai-result"
          ? resultNode
          : q === "#ai-error"
            ? errorNode
            : null,
  };
  try {
    context.cloud.requestRecommendation = async () => {
      throw Error("Provider unavailable");
    };
    bindRecommendation(context, "s", e.name);
    button.onclick();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(resultHTML, "ORIGINAL GUIDANCE");
    assert.equal(errorNode.textContent, "Provider unavailable");
  } finally {
    globalThis.document = previous;
  }
});
