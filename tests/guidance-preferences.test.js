import test from "node:test";
import assert from "node:assert/strict";
import { targetChange, guidanceTable } from "../js/views/guidance-table.js";
import { validTraining, contextPayload } from "../supabase/functions/workout-recommendation/context.js";
import { validRecommendation, buildModelRequest } from "../supabase/functions/workout-recommendation/handler.js";
import { freshState } from "../js/store.js";
import { saveProfile } from "../js/profile-model.js";
import { saveExerciseGuidance } from "../js/exercise-settings.js";
import { guidancePreferences } from "../js/training-context.js";
const target = { setType: "working", weight: 100, unit: "lb", repsMin: 8, repsMax: 10 };
const result = { headline: "Repeat", summary: "Keep load and reps: last set reached near failure. Keep three working sets; prior activity supports skipping the warm-up.", sessionSuggestion: "", sets: Array(3).fill(target) };
test("rule and suggestion survive saving, with per-exercise overrides and legacy rule behavior", () => {
 const s = freshState();
 saveProfile(s, {experience: "Intermediate", workingSets: 3, warmupSets: 1, preferenceMode: "suggestion"});
 assert.equal(guidancePreferences(s).preferenceMode, "suggestion");
 saveExerciseGuidance(s, "Row", { workingSets: 2, warmupSets: 0, preferenceMode: "rule" });
 assert.equal(guidancePreferences(s, "Row").preferenceMode, "rule");
 assert.equal(validTraining({ ...guidancePreferences(s), preferenceMode: "invalid" }), false);
});
test("suggestion allows adjusted counts while rule and absent mode enforce exact counts", () => {
 const training = {experience: "Intermediate", workingSets: 3, warmupSets: 1, preferenceMode: "suggestion", goals: ["Build muscle"]};
 assert.ok(validTraining(training));
 assert.ok(validRecommendation(result, {training}));
 assert.equal(validRecommendation(result, {training: {...training, preferenceMode: "rule"}}), false);
 assert.equal(validRecommendation(result, {training: {...training, preferenceMode: undefined}}), false);
 assert.equal(validRecommendation({...result, sets: [{...target, setType: "warmUp"}]}, {training}), false);
 assert.equal(validRecommendation({...result, sets: Array(7).fill(target)}, {training}), false);
 assert.equal(validRecommendation({...result, sets: [target, ...Array(3).fill({...target, setType: "warmUp"})]}, {training}), false);
 const p = {training, currentSession: {sets: []}, previousSession: null, recentSessions: [], sessionChanges: {alternates: [], skips: []}};
 assert.equal(buildModelRequest(p).text.format.schema.properties.sets.maxItems, 8);
 assert.deepEqual(contextPayload(p).training.goals, ["Build muscle"]);
});
test("indicators handle increases, decreases, bodyweight, ranges and missing history", () => {
 assert.match(targetChange(105, 100, "lb"), /Increase by 5 lb/);
 assert.match(targetChange(0, 10, "kg"), /Decrease by 10 kg/);
 assert.match(targetChange(0, 0), /No change/);
 assert.match(targetChange([8,10], 9), /No change/);
 assert.match(targetChange([8,10], 6), /Increase by 2/);
 assert.match(targetChange([8,10], 12), /Decrease by 2/);
 assert.match(targetChange(100, null), /No comparable previous set/);
});
test("removing warm-ups compares the first working target with the first prior working set", () => {
 const sets = [{weight: 50, reps: 12, setType: "warmUp"}, {weight: 100, reps: 9, setType: "working"}].map((s,i) => ({...s, exerciseName: "Row", sessionID: "old", timestamp: `2026-12-01T10:0${i}:00Z`, notes: ""}));
 const ctx = {store: {state: {profile: {}, sessions: [{sessionID: "old"}], sets}}};
 const html = guidanceTable(ctx, "current", "Row", {...result, sets: [target]});
 assert.match(html, /No change/);
 assert.doesNotMatch(html, /Increase by 50/);
});
