import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { freshState, validateState } from "../js/store.js";
import { filterExercises } from "../js/exercise-catalog.js";
import { workoutCardData } from "../js/workout-card-data.js";
import { workoutMuscleMap } from "../js/views/workout-muscle-map.js";
import { recentVolume } from "../js/model.js";
const catalog = JSON.parse(readFileSync(new URL("../data/exercises.json", import.meta.url)));
const templates = JSON.parse(readFileSync(new URL("../data/templates.json", import.meta.url)));
test("catalog migration retains merged set IDs, active drafts, and private Romanian deadlift work", () => {
  const state = freshState();
  state.sessions.push({sessionID:"active",templateName:"Austin Pull",templateID:"Austin Pull",startedAt:"2026-12-25T12:00:00Z",endedAt:null});
  const names = ["Leg Curls","Dumbbell Hammer Curls","Hammer Curls, Dumbbell","Barbell Romanian Deadlift"];
  state.sets = names.map((exerciseName,i)=>({setID:"set-"+i,sessionID:"active",exerciseName,weight:40,reps:8,notes:"original",timestamp:"2026-12-25T12:05:00Z"}));
  state.customExercises.push({id:"exercise-barbell romanian deadlift",name:names[3],type:"Legs",majorMuscle:"Hamstrings",minorMuscle:"Glutes",equipment:"Barbell",setupNotes:"Rack height 3"});
  state.drafts["active|Dumbbell Hammer Curls"] = [{id:"draft",weight:"50",reps:"8",notes:"draft"}];
  validateState(state,catalog,templates);
  assert.deepEqual(state.sets.map(s=>s.setID),["set-1","set-2","set-3"]);
  assert.equal(state.sets[0].exerciseID,state.sets[1].exerciseID);
  assert.equal(state.sets[2].exerciseID,catalog.find(e=>e.name===names[3]).id);
  assert.equal(state.customExercises.length,0);
  assert.equal(state.exerciseSettings[0].setupNotes,"Rack height 3");
  assert.equal(state.drafts["active|Dumbbell Hammer Curl"][0].notes,"draft");
  assert.equal(state.sessions[0].endedAt,null);
  const current=structuredClone(state);
  validateState(state,catalog,templates);
  assert.deepEqual(state,current);
});
test("new equipment filters and multiple muscle targets work in both summaries", () => {
  assert.ok(filterExercises(catalog,{equipment:"Smith machine"}).length >= 10);
  assert.ok(filterExercises(catalog,{equipment:"Kettlebells"}).some(e=>e.name==="Goblet Squat"));
  const exercise=catalog.find(e=>e.minorMuscle.includes(";") && e.majorMuscle==="Pecs");
  const session={sessionID:"x",startedAt:"2026-12-25T12:00:00Z",endedAt:"2026-12-25T13:00:00Z"};
  const state={...freshState(),sessions:[session],sets:[{sessionID:"x",exerciseName:exercise.name,exerciseID:exercise.id,weight:40,reps:8,timestamp:session.startedAt}]};
  const data=workoutCardData(state,session,catalog);
  const weekly=recentVolume(state,catalog,new Date("2026-12-26"));
  for(const muscle of exercise.minorMuscle.split(";").map(x=>x.trim())) {
    assert.ok(data.muscleSets.has(muscle.toLowerCase()));
    assert.ok(weekly.some(x=>x.muscle===muscle));
  }
  const html=workoutMuscleMap(new Map([["adductors",1],["hip abductors",1],["lower back",1],["rotator cuff",1]]),0);
  for(const name of ["adductors","hip abductors","lower back","rotator cuff"]) assert.match(html,new RegExp('data-muscle="'+name+'"'));
});
