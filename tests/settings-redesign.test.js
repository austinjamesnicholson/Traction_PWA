import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { freshState, validateState } from "../js/store.js";
import { allExercises } from "../js/personal-exercises.js";
import { refreshTesterFixture } from "../scripts/tester-fixture.mjs";
import { cloudDocument, mergeDocuments } from "../js/sync.js";
import { DEFAULT_AI_SHARING, aiSharing } from "../js/ai-sharing.js";
import { DEFAULT_AI_SHARING as SERVER_DEFAULTS } from "../supabase/functions/workout-recommendation/privacy.js";
import { recommendationPayload, recommendationFingerprint } from "../js/recommendations.js";
import { routinePayload } from "../js/ai-routines.js";
import { buildModelRequest, validPayload } from "../supabase/functions/workout-recommendation/handler.js";
import * as routine from "../supabase/functions/routine-generator/spec.js";
import { settings } from "../js/views/settings.js";
import { bindAISettings } from "../js/views/settings-ai.js";
import { bindGeneralSettings } from "../js/views/settings-general.js";
import { effortSymbol, strengthSVG } from "../js/charts/strength-svg.js";
import { strengthData, initialStrengthState, VIEWS } from "../js/charts/strength-data.js";
import { effortLegend } from "../js/charts/strength-history.js";
import { retainedStrengthChart } from "../js/charts/retained-strength.js";
import { referenceSets } from "../scripts/analytics-fixture.mjs";
import { notify } from "../js/ui.js";
const builtin = JSON.parse(readFileSync(new URL("../data/exercises.json", import.meta.url)));
const templates = JSON.parse(readFileSync(new URL("../data/templates.json", import.meta.url)));
function fixture() {
  const s = refreshTesterFixture(freshState(), builtin, templates);
  Object.assign(s.profile, {firstName: "NAME_SENTINEL", lastName: "LAST_SENTINEL", dateOfBirth: "1990-01-01", age: 36});
  const exercises = allExercises(s, builtin), e = exercises.find((e) => e.name === "Tester Cable Row");
  const session = s.sessions.find((r) => r.sessionID === "tester-demo-session-2");
  s.exerciseSettings.find((r) => r.exerciseName === e.name).setupNotes = "SETUP_SENTINEL";
  s.exerciseSettings[0].setupNotes = "SETUP_SENTINEL";
  s.profile.trainingPreferences.anythingElse = "ROUTINE_NOTE_SENTINEL";
  s.sets.filter((r) => r.exerciseName === e.name).forEach((r) => { r.notes = "SET_NOTE_SENTINEL"; });
  return {s, exercises, e, session};
}
test("settings hub links to four focused pages and units exist only under General", () => {
  const {s, exercises} = fixture(), ctx = {store: {state: s}, exercises, routines: s.customRoutines};
  const hub = settings(ctx);
  for (const section of ["general", "ai", "home", "charts"]) assert.match(hub, new RegExp('href="#settings/' + section + '"'));
  assert.doesNotMatch(hub, /<form|Example chart/);
  assert.match(settings(ctx, "general"), /name="weightUnit"/);
  assert.doesNotMatch(settings(ctx, "charts"), /name="weightUnit"/);
  assert.match(settings(ctx, "charts"), /name="colorblind"/);
  assert.match(settings(ctx, "charts"), /Example chart/);
  assert.match(settings(ctx, "home"), /settings-week-settings/);
  assert.doesNotMatch(settings(ctx, "home"), /chart-settings|ai-sharing/);
  assert.match(settings(ctx, "ai"), /settings-guidance/);
  assert.match(settings(ctx, "ai"), /settings-routine/);
  assert.match(settings(ctx, "ai"), /ai-sharing/);
});
test("sharing defaults preserve prior behavior and client/server defaults agree", () => {
  assert.deepEqual(DEFAULT_AI_SHARING, SERVER_DEFAULTS);
  const {s, exercises, e, session} = fixture();
  const workout = recommendationPayload(s,e,session,exercises), plan = routinePayload(s.profile.trainingPreferences,exercises,s);
  assert.ok(validPayload(workout));
  assert.ok(routine.validPayload(plan));
  for (const p of [workout,plan]) {
    assert.equal(p.profileContext, undefined);
    assert.equal(p.machineSetup, undefined);
    assert.doesNotMatch(JSON.stringify(p), /NAME_SENTINEL|LAST_SENTINEL|SETUP_SENTINEL|1990-01-01/);
  }
  assert.match(JSON.stringify(workout), /SET_NOTE_SENTINEL/);
  assert.match(JSON.stringify(plan), /ROUTINE_NOTE_SENTINEL/);
});
test("all optional context can be withheld in both outgoing requests and server model projections", () => {
  const {s, exercises, e, session} = fixture();
  const unfilteredWorkout = recommendationPayload(s,e,session,exercises);
  const unfilteredRoutine = routinePayload(s.profile.trainingPreferences,exercises,s);
  s.profile.aiSharing = Object.fromEntries(Object.keys(DEFAULT_AI_SHARING).map((k) => [k,false]));
  const workout = recommendationPayload(s,e,session,exercises), plan = routinePayload(s.profile.trainingPreferences,exercises,s);
  assert.ok(validPayload(workout)); assert.ok(routine.validPayload(plan));
  assert.equal(workout.previousSession, null);
  for (const k of ["workoutContext", "priorGuidance", "recentSessions"]) assert.deepEqual(workout[k], []);
  assert.deepEqual(workout.currentSession.sets, []);
  assert.deepEqual(plan.history, []);
  assert.equal(plan.anythingElse, "");
  assert.ok(plan.catalog.every((e) => e.preference === "neutral"));
  const forged = {sharing: s.profile.aiSharing, profileContext: {identity: {firstName: "NAME_SENTINEL"}, bodyMetrics: {age:36}}, machineSetup: [{exercise:e.name,notes:"SETUP_SENTINEL"}]};
  for (const [raw,spec] of [[unfilteredWorkout,null],[unfilteredRoutine,routine]]) {
    const p = {...raw,...forged};
    assert.ok(spec ? spec.validPayload(p) : validPayload(p));
    const sent = JSON.parse(buildModelRequest(p,spec).input);
    assert.equal(sent.profileContext, undefined); assert.equal(sent.machineSetup, undefined);
    assert.doesNotMatch(JSON.stringify(sent), /NAME_SENTINEL|SETUP_SENTINEL|SET_NOTE_SENTINEL|ROUTINE_NOTE_SENTINEL/);
    if (spec) { assert.deepEqual(sent.history, []); assert.ok(sent.catalog.every((e) => e.preference === "neutral")); }
    else { assert.deepEqual(sent.currentSession.sets, []); assert.equal(sent.previousSession,null); assert.deepEqual(sent.priorGuidance,[]); }
  }
});
test("optional profile/setup context requires explicit opt-in and never adds exact birth date or credentials", () => {
  const {s, exercises, e, session} = fixture();
  const before = recommendationFingerprint(s,e,session,exercises);
  Object.assign(s.profile.aiSharing, {identity:true,bodyMetrics:true,machineSetup:true,notes:false});
  assert.notEqual(recommendationFingerprint(s,e,session,exercises),before);
  const workout = recommendationPayload(s,e,session,exercises), plan = routinePayload(s.profile.trainingPreferences,exercises,s);
  for (const [p,spec] of [[workout,null],[plan,routine]]) {
    assert.ok(spec ? spec.validPayload(p) : validPayload(p));
    const sent = JSON.parse(buildModelRequest(p,spec).input);
    assert.equal(sent.profileContext.identity.firstName,"NAME_SENTINEL");
    assert.equal(sent.profileContext.bodyMetrics.age,36);
    assert.match(JSON.stringify(sent),/SETUP_SENTINEL/);
    assert.doesNotMatch(JSON.stringify(sent),/SET_NOTE_SENTINEL|ROUTINE_NOTE_SENTINEL|1990-01-01|password|email/);
    assert.equal((spec ? spec.validPayload : validPayload)({...p,profileContext:{identity:{email:"private@example.test"}}}),false);
    assert.equal((spec ? spec.validPayload : validPayload)({...p,sharing:{identity:"yes"}}),false);
  }
});
test("sharing and symbol preferences survive validation, backup and account document merges", () => {
  const {s} = fixture();
  s.profile.aiSharing.history = false;
  s.profile.aiSharing.identity = true;
  s.profile.chartOptions.colorblind = true;
  const next = JSON.parse(JSON.stringify(cloudDocument(s)));
  validateState(next,builtin,templates);
  const merged = mergeDocuments(freshState(),next,freshState()).data;
  assert.equal(aiSharing(merged).history,false);
  assert.equal(aiSharing(merged).identity,true);
  assert.equal(merged.profile.chartOptions.colorblind,true);
  assert.deepEqual([...merged.sets].sort((a,b)=>a.setID.localeCompare(b.setID)),[...s.sets].sort((a,b)=>a.setID.localeCompare(b.setID)));
  assert.throws(() => validateState({...next,profile:{...next.profile,aiSharing:{unknown:true}}},builtin,templates));
});
test("colorblind mode has six distinct symbols with matching legends in all perspectives", () => {
  const marks = [1,2,3,4,5,null].map((effort) => effortSymbol(effort,"#aaa",12,12,5,true));
  assert.equal(new Set(marks).size,6);
  assert.match(marks[1],/<rect/); assert.match(marks[2],/<path/); assert.match(marks[5],/fill="none"/);
  const raw = [1,2,3,4,5,null].map((effort,i) => ({setID:"s"+i, sessionID:"sample", timestamp:`2026-12-15T10:0${i}:00Z`, weight:100,reps:10-i,effort,effortScale:5,effortModel:"rir-v1",setType:"working"}));
  const original = structuredClone(raw), points = strengthData(raw);
  for (const view of Object.keys(VIEWS)) for (const width of [280,390,1100]) {
    const svg = strengthSVG(points,{...initialStrengthState(points),colorblind:true,view},width,350).svg;
    assert.match(svg,/<rect class="strength-dot"/); assert.match(svg,/strength-unknown-symbol/);
    assert.equal((svg.match(/role="button"/g)||[]).length,6);
    assert.doesNotMatch(svg,/NaN|Infinity/);
  }
  assert.match(effortLegend(true),/<rect class="strength-dot"/);
  assert.doesNotMatch(effortLegend(false),/<rect|<path/);
  assert.deepEqual(raw,original);
});
test("General and AI forms save to the owning journal and ignore stale-account actions", () => {
  const {s} = fixture(), old = globalThis.document;
  const nodes = {
    "#unit-settings": {elements:{weightUnit:{value:"kg"}}}, "#routine":{},"#export":{},"#import":{},"#check-update":{},
    "#settings-guidance":{}, "#settings-routine":{elements:{equipment:{value:"Commercial gym"}}}, "#settings-home-equipment":{},
    "#ai-sharing":{elements:Object.fromEntries(Object.keys(DEFAULT_AI_SHARING).map((k)=>[k,{checked:k==="identity"}]))},
    "#toast":{classList:{add(){},remove(){}}},
  };
  const ctx = {store:{state:s,update:fn=>fn(s)},cloud:{account:{id:"owner"}}};
  globalThis.document={querySelector:q=>nodes[q]};
  try {
    bindGeneralSettings(ctx); bindAISettings(ctx);
    nodes["#unit-settings"].onsubmit({preventDefault(){}});
    assert.equal(s.profile.weightUnit,"kg");
    nodes["#ai-sharing"].onsubmit({preventDefault(){}});
    assert.equal(s.profile.aiSharing.identity,true); assert.equal(s.profile.aiSharing.history,false);
    ctx.cloud.account.id="other";
    nodes["#unit-settings"].elements.weightUnit.value="lb";
    nodes["#ai-sharing"].elements.identity.checked=false;
    nodes["#unit-settings"].onsubmit({preventDefault(){}});
    nodes["#ai-sharing"].onsubmit({preventDefault(){}});
    assert.equal(s.profile.weightUnit,"kg"); assert.equal(s.profile.aiSharing.identity,true);
  } finally { globalThis.document=old; clearTimeout(notify.timer); }
});
test("Retained strength chart distinguishes sessions with symbols and date-only legends", () => {
  const raw = referenceSets();
  const chart = retainedStrengthChart(raw,{colorblind:true});
  assert.match(chart.svg,/stroke-dasharray="7 3"/);
  assert.match(chart.svg,/<rect class="strength-dot"/);
  assert.match(chart.legend,/\d+\/\d+\/\d+/);
  assert.doesNotMatch(chart.legend,/S1|session-/);
  assert.doesNotMatch(retainedStrengthChart(raw,{colorblind:false}).svg,/stroke-dasharray="7 3"/);
});
