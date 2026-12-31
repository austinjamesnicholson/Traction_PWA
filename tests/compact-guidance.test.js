import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { freshState } from "../js/store.js";
import { recommendationCard, guidanceSummary } from "../js/views/recommendation-card.js";
import { hub } from "../js/views/hub.js";
import {
  saveRecommendation,
  validRecommendation as validSaved,
} from "../js/recommendations.js";
import { validRecommendation } from "../supabase/functions/workout-recommendation/handler.js";
import {
  effortInput,
  effortLabel,
  effortValue,
  EFFORT_LABELS,
  EFFORT_HINTS,
} from "../js/training-context.js";
const exercises = JSON.parse(
    readFileSync(new URL("../data/exercises.json", import.meta.url)),
  ),
  e = exercises[0];
const target = {
  setType: "working",
  weight: 50,
  unit: "lb",
  repsMin: 8,
  repsMax: 10,
};
const result = {
  headline: "Your next sets",
  summary: "Your last session supports holding the same weight.",
  sessionSuggestion: "",
  sets: [target],
};
test("new AI output is concise and allows no caution; archived longer guidance remains readable", () => {
  assert.ok(validRecommendation(result));
  assert.ok(validSaved(result));
  assert.equal(
    validRecommendation({ ...result, summary: "x".repeat(601) }),
    false,
  );
  assert.equal(
    validRecommendation({ ...result, sessionSuggestion: "x".repeat(161) }),
    false,
  );
  assert.ok(
    validSaved({ ...result, summary: "Older saved guidance. ".repeat(20) }),
  );
});
test("five SVG levels leave six and ten level records on their original scales", () => {
  assert.deepEqual(EFFORT_LABELS, [
    "Very easy",
    "Moderate",
    "Challenging",
    "Near failure",
    "Failure",
  ]);
  assert.deepEqual(EFFORT_HINTS, [
    "5+ reps left",
    "About 3–5 left",
    "2 reps left",
    "1 rep left",
    "0 reps left",
  ]);
  assert.deepEqual(effortInput("5"), {
    effort: 5,
    effortScale: 5,
    effortModel: "rir-v1",
  });
  assert.throws(() => effortInput("6"));
  assert.deepEqual(effortInput("legacy:6:6"), {
    effort: 6,
    effortScale: 6,
    effortModel: null,
  });
  assert.deepEqual(effortInput("legacy:10:8"), {
    effort: 8,
    effortScale: 10,
    effortModel: null,
  });
  assert.match(
    effortLabel({ effort: 6, effortScale: 6, effortModel: null }),
    /6\/6.*legacy/,
  );
  assert.equal(effortValue(10, 10), 10);
});
test("previous data is visible beside targets, including before AI is requested", () => {
  const s = freshState();
  s.sessions = [
    {
      sessionID: "old",
      startedAt: "2026-12-01T10:00:00Z",
      endedAt: "2026-12-01T11:00:00Z",
      templateName: "Austin Push",
    },
    {
      sessionID: "now",
      startedAt: "2026-12-08T10:00:00Z",
      endedAt: null,
      templateName: "Austin Push",
    },
  ];
  s.sets = [
    {
      setID: "prior",
      sessionID: "old",
      exerciseName: e.name,
      weight: 45,
      reps: 12,
      notes: "",
      timestamp: "2026-12-01T10:01:00Z",
    },
  ];
  const ctx = {
    store: { state: s },
    exercises,
    cloud: { account: { id: "test" } },
  };
  const before = recommendationCard(ctx, "now", e.name);
  assert.ok(before.includes("45 lb"));
  assert.ok(before.includes("Previous session"));
  assert.ok(before.includes("AI targets"));
  const entry = hub(ctx, "now", e.name);
  assert.match(entry, /class="exercise-guidance" open/);
  assert.match(entry, /<div class="section-head set-entry-heading"><h2>Set Entry<\/h2><button/);
  assert.doesNotMatch(entry, /Ready to log|draft-status/);
  saveRecommendation(s, {
    id: "r",
    sessionID: "now",
    exerciseName: e.name,
    generatedAt: "2026-12-08T10:01:00Z",
    fingerprint: "x",
    result,
  });
  const after = recommendationCard(ctx, "now", e.name);
  assert.ok(after.includes("45 lb"));
  assert.ok(after.includes("50 lb"));
  assert.ok(after.includes(result.summary));
  assert.ok(after.includes('class="guidance-table"'));
});

test("guidance formats inline evidence labels and preserves legacy summaries", () => {
  const text = "Most recent session: 195 lb hit 8 then dropped to 5. Earlier history: 190 lb gave 9, 8, 6. Current workout: No other activity is logged. Progression: Add 5 lb only if all sets reach 8 reps.";
  for (const summary of [text, text.replaceAll(/\. (Earlier history|Current workout|Progression):/g, ".\n$1:" )]) {
    const markup = guidanceSummary(summary);
    assert.match(markup, /<dt>Most recent session<\/dt><dd>195 lb hit 8 then dropped to 5\.<\/dd>/);
    assert.match(markup, /<dt>Earlier history<\/dt><dd>190 lb gave 9, 8, 6\.<\/dd>/);
    assert.match(markup, /<dt>Current workout<\/dt><dd>No other activity is logged\.<\/dd>/);
    assert.match(markup, /<dt>Progression<\/dt><dd>Add 5 lb only if all sets reach 8 reps\.<\/dd>/);
  }
  assert.match(guidanceSummary("**Most recent session:** A < B. **Progression:** Hold."), /A &lt; B/);
  assert.match(guidanceSummary(result.summary), /class="guidance-why"/);
});
