import test from "node:test";
import assert from "node:assert/strict";
import { freshState, validateState } from "../js/store.js";
import { groupSession, groupProgress, mergeGroupPlan, relativeTrend, sharedPlan } from "../js/social-model.js";
import { belongsToRoutine } from "../js/routine-period.js";
import { commitExerciseSets } from "../js/exercise-log.js";
import { setEntry } from "../js/views/set-entry.js";
import { readFileSync } from "node:fs";
const exercises=JSON.parse(readFileSync(new URL("../data/exercises.json",import.meta.url)));
const catalog=exercises.slice(0,4);
const id="00000000-0000-4000-8000-000000000001";
const sessionId="00000000-0000-4000-8000-000000000002";
const block=(i,exercise=i)=>({id:"b"+i,kind:"singleExercise",exercises:[catalog[exercise].id]});
const group={id,title:"Partner workout",revision:1,plan:[block(0),block(1)],me:{sessionId,startedAt:"2026-12-18T18:00:00Z",status:"training",revision:1,shareProgress:false,shareRelative:false}};
test("group starts once, respects active session, and remains independent of routines",()=>{
  const state=freshState();
  state.sessions.push({sessionID:"other",endedAt:null});
  assert.throws(()=>groupSession(state,group,catalog,exercises),/current workout/);
  state.sessions=[];
  const session=groupSession(state,group,catalog,exercises);
  assert.equal(groupSession(state,group,catalog,exercises),session);
  assert.equal(state.sessions.length,1);
  assert.equal(belongsToRoutine(session,{workouts:[{id:session.templateID}]}),false);
  validateState(state,exercises,[]);
  assert.deepEqual(sharedPlan(session.templateSnapshot,exercises,catalog).map(b=>b.exercises),group.plan.map(b=>b.exercises));
});
test("plan revisions preserve saved work and local drafts; progress payload has no raw data",()=>{
  const state=freshState(), session=groupSession(state,group,catalog,exercises);
  const name=catalog[0].name, other=catalog[1].name;
  state.sets.push({sessionID:sessionId,exerciseName:name,weight:100,reps:10,notes:"private"});
  state.drafts[sessionId+"|"+other]=[{weight:"55",reps:"8"}];
  const next={...group,revision:2,plan:[block(0,2),block(1,3)]};
  assert.equal(mergeGroupPlan(state,session,next,catalog,exercises),true);
  assert.deepEqual(session.templateSnapshot.items.map(b=>b.exercises),[[name],[other]]);
  const payload=groupProgress(state,session,next);
  assert.deepEqual(payload.protectedIds,["b0","b1"]);
  assert.equal(payload.progress,0);
  assert.equal(payload.relative,null);
  assert.ok(!JSON.stringify(payload).includes("private"));
  assert.equal(groupProgress(state,session,{...next,me:{...group.me,shareProgress:true}}).progress,1);
});
test("relative indicator suppresses changed setup, missing effort and rest, and returns a category only",()=>{
  const base={sessionID:sessionId,exerciseName:"Press",exerciseID:"press",weightUnit:"lb",setupKey:"same",resistanceMode:"external",setType:"working",effortModel:"rir-v1",effortScale:5,effort:3,weight:100,reps:10,timestamp:"2026-12-18T18:00:00Z",setID:"one",setStartedAt:"2026-12-18T18:00:00Z",completedAt:"2026-12-18T18:01:00Z"};
  const next={...base,setID:"two",timestamp:"2026-12-18T18:03:00Z",setStartedAt:"2026-12-18T18:03:00Z",completedAt:"2026-12-18T18:04:00Z",restSource:"measured",restSeconds:120};
  assert.equal(relativeTrend([base,next]),"stable");
  assert.equal(relativeTrend([base,{...next,weight:70}]),"substantial");
  assert.equal(relativeTrend([base,{...next,setupKey:"different"}]),"insufficient");
  assert.equal(relativeTrend([base,{...next,effort:undefined}]),"insufficient");
  assert.equal(relativeTrend([base,{...next,restSource:"estimated"}]),"insufficient");
  assert.equal(relativeTrend([base,{...next,qualityFlags:["pain"]}]),"insufficient");
});
test("optional timing controls on group sets produce eligible measured-rest data through normal saving",()=>{
  const state=freshState();
  const session=groupSession(state,group,catalog,exercises);
  const exercise=catalog[0];
  const first={id:"first",setID:null,weight:100,reps:8,notes:"",effort:3,effortScale:5,
    effortModel:"rir-v1",setType:"working",timestamp:"2026-12-18T18:00:00Z",
    setStartedAt:"2026-12-18T18:00:00Z",completedAt:"2026-12-18T18:01:00Z"};
  const second={...first,id:"second",timestamp:"2026-12-18T18:03:00Z",setStartedAt:"2026-12-18T18:03:00Z",completedAt:"2026-12-18T18:04:00Z"};
  const html=setEntry(first,0,"Unsaved",undefined,"lb",{group:true});
  assert.match(html,/data-group-timing="start"/);
  assert.match(html,/data-group-quality="pain"/);
  assert.doesNotMatch(setEntry(first,0,"Unsaved"),/data-group-timing/);
  commitExerciseSets(state,session.sessionID,exercise.name,[first,second],exercise);
  assert.equal(state.sets[1].restSource,"measured");
  assert.equal(state.sets[1].restSeconds,120);
  assert.equal(relativeTrend(state.sets),"stable");
});
