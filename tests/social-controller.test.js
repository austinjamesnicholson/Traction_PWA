import test from "node:test";
import assert from "node:assert/strict";
import { createSocial } from "../js/social-controller.js";
import { freshState } from "../js/store.js";
import { groupSession } from "../js/social-model.js";

test("social controller keeps private logging available offline, publishes changed progress once, then finishes on reconnect", async () => {
  const previousNavigator=Object.getOwnPropertyDescriptor(globalThis,"navigator");
  const previousDocument=globalThis.document;
  const navigator={onLine:true};
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:navigator});
  globalThis.document={hidden:false,querySelector:()=>null,activeElement:null};
  try {
    const state=freshState(), catalog=[{id:"exercise",name:"Press"}];
    const group={id:"group",title:"Workout",revision:1,plan:[{id:"block",kind:"singleExercise",exercises:["exercise"]}],
      me:{sessionId:"session",startedAt:"2026-12-27T12:00:00Z",status:"training",revision:1,shareProgress:true,shareRelative:false}};
    const session=groupSession(state,group,catalog,catalog);
    const calls=[];
    const ctx={routeKey:"session/session",exercises:catalog,store:{state,update:fn=>fn(state)},render(){},
      cloud:{account:{id:"owner"},async socialCommand(command,payload) {
        calls.push({command,payload});
        if(command==="list")return {groups:[{id:group.id}],catalog};
        if(command==="group_get")return structuredClone(group);
        if(command==="group_sync"){
          group.me.revision++;
          group.me.status=payload.status;
          return structuredClone(group);
        }
        throw Error("Unexpected command");
      }}};
    const controller=createSocial(ctx);
    await controller.refresh();
    assert.equal(calls.filter(c=>c.command==="group_sync").length,1);
    await controller.refresh();
    assert.equal(calls.filter(c=>c.command==="group_sync").length,1);
    navigator.onLine=false;
    state.sets.push({sessionID:session.sessionID,exerciseName:"Press",weight:80,reps:10,notes:"my private note",timestamp:"2026-12-27T12:05:00Z"});
    session.endedAt="2026-12-27T12:30:00Z";
    ctx.routeKey="history";
    await controller.refresh();
    assert.equal(calls.filter(c=>c.command==="group_sync").length,1);
    navigator.onLine=true;
    await controller.refresh();
    const syncs=calls.filter(c=>c.command==="group_sync");
    assert.equal(syncs.length,2);
    assert.equal(syncs[1].payload.status,"finished");
    assert.equal(syncs[1].payload.progress,1);
    assert.ok(!JSON.stringify(syncs[1]).includes("private note"));
    await controller.refresh();
    assert.equal(calls.filter(c=>c.command==="group_sync").length,2);
    ctx.cloud.account={id:"other"};
    assert.equal(controller.group,null);
    assert.equal(controller.list,null);
  } finally {
    if(previousNavigator)Object.defineProperty(globalThis,"navigator",previousNavigator);
    else delete globalThis.navigator;
    globalThis.document=previousDocument;
  }
});
