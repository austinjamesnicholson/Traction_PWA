import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  parseWorkoutTarget, validWorkoutTarget, workoutTiming,
  formatWorkoutClock, workoutTimerText, workoutTargetResult,
} from "../js/workout-timer.js";
import { createStore, validateState, freshState } from "../js/store.js";
import { cloudDocument, mergeDocuments } from "../js/sync.js";
import { bindWorkouts } from "../js/views/workouts.js";
import { notify } from "../js/ui.js";

const start = Date.parse("2026-12-31T18:00:00Z");
const session = { sessionID: "timer", templateName: "Test", startedAt: new Date(start).toISOString(), endedAt: null };
const exercises = JSON.parse(readFileSync(new URL("../data/exercises.json", import.meta.url)));
const templates = JSON.parse(readFileSync(new URL("../data/templates.json", import.meta.url)));

test("workout timing uses elapsed wall time, handles no target and freezes at completion", () => {
  assert.deepEqual(workoutTiming(session, start+75_000), {
    elapsedSeconds:75, targetSeconds:null, remainingSeconds:null, percent:null,
  });
  assert.deepEqual(workoutTimerText(workoutTiming(session, start+75_000)), {elapsed:"1:15 elapsed",remaining:""});
  const targeted = {...session,durationTargetMinutes:60};
  const half = workoutTiming(targeted,start+1_800_000);
  assert.equal(half.percent,50);
  assert.deepEqual(workoutTimerText(half), { elapsed:"30:00 / 1:00:00", remaining:"30:00 left" });
  assert.equal(workoutTimerText(workoutTiming(targeted,start+3_600_000)).remaining,"Target reached");
  const over = workoutTiming(targeted,start+3_605_000);
  assert.equal(over.percent,100);
  assert.equal(workoutTimerText(over).remaining,"+0:05 over");
  const completed = {...targeted,endedAt:new Date(start+3_300_000).toISOString()};
  assert.equal(workoutTiming(completed,start+86_400_000).elapsedSeconds,3300);
  assert.equal(workoutTargetResult(completed),"Target 60 min - 5:00 under target");
  assert.equal(workoutTiming(targeted,start-60_000).elapsedSeconds,0);
  assert.equal(formatWorkoutClock(3661),"1:01:01");
});

test("target minutes are optional, validated, and retained by sync and backups", () => {
  assert.equal(parseWorkoutTarget(""),null);
  assert.equal(parseWorkoutTarget("45"),45);
  assert(validWorkoutTarget(undefined));
  for (const invalid of ["0","-5","1.5","1441","bad","Infinity"]) assert.throws(()=>parseWorkoutTarget(invalid));
  const state=freshState();
  state.sessions=[{...session,templateID:templates[0].id}];
  validateState(state,exercises,templates);
  const revised=structuredClone(state);
  revised.sessions[0].durationTargetMinutes=45;
  validateState(revised,exercises,templates);
  assert.equal(cloudDocument(revised).sessions[0].durationTargetMinutes,45);
  assert.equal(mergeDocuments(state,revised,state).data.sessions[0].durationTargetMinutes,45);
  revised.sessions[0].durationTargetMinutes=null;
  validateState(revised,exercises,templates);
  revised.sessions[0].durationTargetMinutes="45";
  assert.throws(()=>validateState(revised,exercises,templates),/invalid workout/);
});

test("workout selection opens optional target form, starts only on confirmation and preserves target", async () => {
  const values = new Map();
  const storage = {getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)};
  const store=createStore(storage,exercises,templates);
  const button={dataset:{start:templates[0].id}};
  const form={};
  const dialog={innerHTML:"",querySelector:q=>q==="form"?form:null,querySelectorAll:()=>[],showModal(){this.open=true;},close(){this.open=false;}};
  const toast={classList:{add(){},remove(){}}};
  const previous={document:globalThis.document,location:globalThis.location,FormData:globalThis.FormData};
  globalThis.document={querySelector:q=>q==="#modal"?dialog:q==="#toast"?toast:null,querySelectorAll:q=>q==="[data-start]"?[button]:[]};
  globalThis.location={hash:""};
  let minutes="45";
  globalThis.FormData=class {get(){return minutes;}};
  const ctx={store,templates,routines:[],cloud:{account:{id:"tester"}}};
  try {
    bindWorkouts(ctx);
    button.onclick();
    assert.match(dialog.innerHTML,/Target duration \(minutes, optional\)/);
    assert.equal(store.state.sessions.length,0);
    await form.onsubmit({preventDefault(){},target:{}});
    assert.equal(store.state.sessions[0].durationTargetMinutes,45);
    assert.match(globalThis.location.hash,/^#session\//);
    assert.equal(dialog.open,false);
    store.replace(freshState());
    button.onclick();
    minutes="";
    await form.onsubmit({preventDefault(){},target:{}});
    assert.equal(store.state.sessions[0].durationTargetMinutes,null);
    store.replace(freshState());
    button.onclick();
    ctx.cloud.account.id="other";
    await form.onsubmit({preventDefault(){},target:{}});
    assert.equal(store.state.sessions.length,0);
    assert.match(toast.textContent,/account changed/);
  } finally {
    Object.assign(globalThis,previous);
    clearTimeout(notify.timer);
  }
});

