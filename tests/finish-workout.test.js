import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { freshState, validateState, createStore } from "../js/store.js";
import { blocksFor, skipBlock, sessionSets, completedWorkout } from "../js/model.js";
import { metadataOf } from "../js/set-metadata.js";
import { setPounds } from "../js/display-settings.js";
import { newDraft, exerciseDraftHasChanges } from "../js/exercise-log.js";
import { pendingWorkoutDrafts, workoutDraftSignature, finishWorkout } from "../js/workout-completion.js";
import { sessionEditDraft, saveSessionEdit } from "../js/session-editor.js";
import { bindSession } from "../js/views/workouts.js";
import { bindHub, hasUnsavedChanges, clearDirty } from "../js/views/hub.js";
import { cloudDocument } from "../js/sync.js";
import { notify } from "../js/ui.js";
const exercises = JSON.parse(readFileSync(new URL("../data/exercises.json", import.meta.url)));
const templates = JSON.parse(readFileSync(new URL("../data/templates.json", import.meta.url)));
const end = "2026-12-18T19:00:00.000Z";
function fixture() {
  const s = freshState();
  s.sessions = [{ sessionID: "finish", templateID: templates[0].id, templateName: templates[0].name,
    templateSnapshot: structuredClone(templates[0]), startedAt: "2026-12-18T18:00:00.000Z", endedAt: null }];
  const blocks = blocksFor(s.sessions[0].templateSnapshot, exercises);
  const name = blocks[0].exercises[0];
  s.sets = [{ setID: "saved", sessionID: "finish", exerciseName: name, weight: 100, reps: 8,
    notes: "Keep my actual set", effort: 6, effortScale: 10, timestamp: "2026-12-18T18:10:00.000Z" }];
  return { s, blocks, name };
}
function savedRows(sets) {
  return sets.map((s) => ({ ...metadataOf(s), id: s.setID, setID: s.setID, weight: setPounds(s), reps: String(s.reps),
    notes: s.notes, effort: s.effort ?? null, effortScale: s.effortScale || 10, setType: s.setType || "working", timestamp: s.timestamp }));
}
const blank = () => newDraft([], [], Date.parse("2026-12-18T18:20:00Z"));

test("empty keys, blank rows, type defaults, and AI-only targets are not unfinished sets", () => {
  for (const rows of [[], [blank()], [{...blank(),setType:"warmUp"}],
    [{...blank(),setType:"working",guidanceDefault:{weight:120,reps:8,repsMax:10,recommendationID:"example",recommendationSlot:0}}]])
    assert.equal(exerciseDraftHasChanges(rows), false);
  const {s} = fixture();
  assert.equal(exerciseDraftHasChanges([...savedRows(s.sets),blank()],s.sets),false);
  const unrated = {...s.sets[0],effort:null};
  assert.equal(exerciseDraftHasChanges([{...savedRows([unrated])[0],effortScale:5,effortModel:"rir-v1"}],[unrated]),false);
  const kg = {...s.sets[0],weight:50,weightUnit:"kg"};
  assert.equal(exerciseDraftHasChanges(savedRows([kg]),[kg]),false);
});

test("partial values, bodyweight zero, notes, effort and timing remain protected", () => {
  for (const value of [{weight:0},{weight:"0"},{reps:1},{notes:"Not completed due to pain"},
    {effort:3},{qualityFlags:["pain"]},{completedAt:end},{setStartedAt:end},{prescribedRestSeconds:0}])
    assert.equal(exerciseDraftHasChanges([{...blank(),...value}]),true,JSON.stringify(value));
  const {s} = fixture();
  for (const value of [{weight:0},{reps:7},{notes:"edited"},{effort:null},{effortScale:6},{setType:"warmUp"},{qualityFlags:["technique"]}])
    assert.equal(exerciseDraftHasChanges([{...savedRows(s.sets)[0],...value}],s.sets),true,JSON.stringify(value));
  const timed = {...s.sets[0],completedAt:end};
  assert.equal(exerciseDraftHasChanges([{...savedRows([timed])[0],completedAt:null}],[timed]),true);
  assert.equal(exerciseDraftHasChanges([],s.sets),true,"deleting a saved set is a real edit");
  const second = {...s.sets[0],setID:"second"};
  assert.equal(exerciseDraftHasChanges(savedRows([second,s.sets[0]]),[s.sets[0],second]),true);
});

test("the reported case finishes with saved sets and two skipped exercises that retain empty drafts", () => {
  const {s,blocks,name} = fixture();
  skipBlock(s,s.sessions[0],blocks[1],"No time","Not enough time");
  skipBlock(s,s.sessions[0],blocks[2],"Equipment busy","Equipment occupied");
  s.drafts["finish|"+name] = [...savedRows(s.sets),blank()];
  s.drafts["finish|"+blocks[1].exercises[0]] = [];
  s.drafts["finish|"+blocks[2].exercises[0]] = [{...blank(),guidanceDefault:{weight:80,reps:8}}];
  s.sessions.push({...s.sessions[0],sessionID:"finish-other"});
  s.drafts["finish-other|"+name] = [{...blank(),weight:20,reps:5}];
  const sets = structuredClone(s.sets), skips = structuredClone(s.skips), other = structuredClone(s.drafts["finish-other|"+name]);
  assert.deepEqual(pendingWorkoutDrafts(s,"finish"),[]);
  finishWorkout(s,"finish",{timestamp:end});
  assert.equal(completedWorkout(s.sessions[0]),true);
  assert.deepEqual(s.sets,sets); assert.deepEqual(s.skips,skips);
  assert.deepEqual(Object.keys(s.drafts),["finish-other|"+name]);
  assert.deepEqual(s.drafts["finish-other|"+name],other);
  validateState(s,exercises,templates);
  validateState(cloudDocument(s),exercises,templates);
});

test("skipping an exercise does not silently discard entered values; explicit discard preserves saved records", () => {
  const {s,blocks,name} = fixture();
  skipBlock(s,s.sessions[0],blocks[1],"Stopped","Fatigue");
  s.drafts["finish|"+name] = [];
  s.drafts["finish|"+blocks[1].exercises[0]] = [{...blank(),notes:"Keep or review this note"}];
  const before = structuredClone(s);
  assert.equal(pendingWorkoutDrafts(s,"finish").length,2);
  assert.throws(()=>finishWorkout(s,"finish",{timestamp:end}),/Review unsaved changes/);
  assert.deepEqual(s,before);
  assert.throws(()=>finishWorkout(s,"finish",{discardDrafts:true,timestamp:end}),/changed/);
  assert.deepEqual(s,before);
  finishWorkout(s,"finish",{discardDrafts:true,expectedDrafts:workoutDraftSignature(s,"finish"),timestamp:end});
  assert.deepEqual(s.sets,before.sets); assert.deepEqual(s.skips,before.skips);
  assert.deepEqual(s.drafts,{});
});

test("confirmation rechecks new edits and active status without changing any records on rejection", () => {
  const {s,name} = fixture();
  s.drafts["finish|"+name] = [{...blank(),weight:50,reps:8}];
  const expectedDrafts = workoutDraftSignature(s,"finish");
  s.drafts["finish|"+name][0].weight = 55;
  const before = structuredClone(s);
  assert.throws(()=>finishWorkout(s,"finish",{discardDrafts:true,expectedDrafts,timestamp:end}),/changed/);
  assert.deepEqual(s,before);
  delete s.drafts["finish|"+name];
  assert.throws(()=>finishWorkout(s,"finish",{timestamp:"2020-01-01"}),/precede/);
  assert.equal(s.sessions[0].endedAt,null);
  finishWorkout(s,"finish",{timestamp:end});
  assert.throws(()=>finishWorkout(s,"finish",{timestamp:end}),/no longer active/);
});

test("removing an empty exercise block succeeds while real drafts and saved-set deletions remain protected", () => {
  for (const rows of [[],[blank()],[{...blank(),guidanceDefault:{weight:90,reps:8}}]]) {
    const {s,blocks} = fixture(), name = blocks[1].exercises[0];
    s.drafts["finish|"+name] = rows;
    const expected = JSON.stringify(s.sessions[0].templateSnapshot);
    const draft = sessionEditDraft(s.sessions[0],templates,exercises);
    draft.items = draft.items.filter((b)=>b.id!==blocks[1].id);
    const sets = structuredClone(s.sets);
    saveSessionEdit(s,"finish",draft,exercises,expected);
    assert.equal(s.drafts["finish|"+name],undefined); assert.deepEqual(s.sets,sets);
  }
  const {s,blocks,name} = fixture();
  s.drafts["finish|"+name] = [];
  const expected = JSON.stringify(s.sessions[0].templateSnapshot);
  const draft = sessionEditDraft(s.sessions[0],templates,exercises);
  draft.items = draft.items.filter((b)=>b.id!==blocks[0].id);
  assert.throws(()=>saveSessionEdit(s,"finish",draft,exercises,expected),/drafts/);
});

test("deleting the last empty row clears its key and adding an empty row does not mark work unsaved", () => {
  const {s,name} = fixture();
  s.sets = [];
  const row = blank(), remove = {dataset:{remove:row.id}};
  const rowsNode = {innerHTML:"",querySelectorAll:q=>q==="[data-remove]"?[remove]:[],querySelector:()=>({focus(){}})};
  const nodes = {"#set-rows":rowsNode,"#draft-status":{},"#set-error":{},"#add-set":{},"#sets-form":{},"#discard":{}};
  const ctx = {store:{state:s,update:fn=>fn(s)},rows:[row],draftKey:"finish|"+name,exercises,cloud:{account:null},render(){}};
  s.drafts[ctx.draftKey] = [row];
  const old = globalThis.document;
  globalThis.document = {querySelector:q=>nodes[q]||null};
  try {
    bindHub(ctx,"finish",name);
    remove.onclick();
    assert.equal(s.drafts[ctx.draftKey],undefined);
    nodes["#add-set"].onclick();
    assert.equal(hasUnsavedChanges(),false);
    assert.equal(s.drafts[ctx.draftKey],undefined);
  } finally {globalThis.document=old;clearDirty();}
});

test("finish UI identifies real drafts, offers review links and an explicit discard action, and rejects stale owners", async () => {
  const {s,name} = fixture();
  s.drafts["finish|"+name] = [{...blank(),weight:50,reps:8}];
  const values = new Map(), storage = {getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)};
  const store = createStore(storage,exercises,templates);
  store.replace(s);
  const form = {}, dialog = {innerHTML:"",querySelector:q=>q==="form"?form:null,querySelectorAll:()=>[],showModal(){this.open=true;},close(){this.open=false;}};
  const nodes = {"#end-workout":{},"#modal":dialog,"#toast":{classList:{add(){},remove(){}}}};
  const before = {document:globalThis.document,location:globalThis.location,FormData:globalThis.FormData};
  globalThis.document={querySelector:q=>nodes[q]||null,querySelectorAll:()=>[]};
  globalThis.location={hash:""}; globalThis.FormData=class {};
  const ctx={store,exercises,templates,cloud:{account:{id:"owner"}},render(){}};
  try {
    store.update((state) => { state.drafts["finish|"+name] = [...savedRows(state.sets),{...blank(),guidanceDefault:{weight:120,reps:8}}]; });
    bindSession(ctx,"finish"); nodes["#end-workout"].onclick();
    assert.match(dialog.innerHTML,/Finish this workout/);
    assert.doesNotMatch(dialog.innerHTML,/Unsaved exercise changes/);
    await form.onsubmit({preventDefault(){},target:{}});
    assert.ok(store.state.sessions[0].endedAt);
    assert.deepEqual(store.state.sets,s.sets);
    store.replace(s);
    bindSession(ctx,"finish"); nodes["#end-workout"].onclick();
    assert.match(dialog.innerHTML,/Unsaved exercise changes/);
    assert.match(dialog.innerHTML,/#hub\/finish\//);
    assert.match(dialog.innerHTML,/Discard drafts &amp; finish/);
    ctx.cloud.account.id="another";
    await form.onsubmit({preventDefault(){},target:{}});
    assert.equal(store.state.sessions[0].endedAt,null);
    assert.match(nodes["#toast"].textContent,/account changed/);
    ctx.cloud.account.id="owner";
    nodes["#end-workout"].onclick();
    await form.onsubmit({preventDefault(){},target:{}});
    assert.ok(store.state.sessions[0].endedAt);
    assert.deepEqual(store.state.sets,s.sets);
    assert.equal(globalThis.location.hash,"#history/finish");
  } finally {Object.assign(globalThis,before);clearTimeout(notify.timer);}
});
