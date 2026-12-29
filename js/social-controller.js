import { groupProgress, mergeGroupPlan } from "./social-model.js";

export function createSocial(ctx) {
  let owner, list, group, error, busy = false, published = new Map(), epoch = 0;
  let renderPending = false;
  function reset() {
    const next = ctx.cloud.account?.id;
    if (next !== owner) {
      owner = next; list = group = error = null; busy = false; published = new Map(); epoch++;
      renderPending = false;
    }
  }
  const pending = s => !published.has(s.sessionID) ||
    published.get(s.sessionID).status !== (s.cancelledAt ? "left" : s.endedAt ? "finished" : "training");
  const relevant = () => /^(friends|group)(\/|$)/.test(ctx.routeKey);
  const canRender = () => relevant() && !document.querySelector("#modal")?.open &&
    !document.activeElement?.matches("input, select, textarea, button");
  async function refresh(force = false) {
    reset();
    if (!owner || busy || !navigator.onLine || document.hidden) return;
    const current = epoch;
    const routeId = ctx.routeKey.startsWith("group/") ? ctx.routeKey.split("/")[1] : null;
    const sessions = ctx.store.state.sessions.filter(s => s.groupID);
    const linked = sessions.find(s => !s.endedAt) || sessions.filter(pending).at(-1);
    if (!relevant() && !linked) return;
    busy = true;
    const before = JSON.stringify([list,group,error]);
    try {
      if (relevant() || !list || linked) {
        const data = await ctx.cloud.socialCommand("list");
        if (current !== epoch) return;
        list = data;
      }
      const gid = routeId || linked?.groupID;
      if (gid && list?.groups.some(g => g.id === gid)) {
        let result = await ctx.cloud.socialCommand("group_get", { id: gid });
        if (current !== epoch) return;
        group = result;
        const session = sessions.find(s => s.groupID === gid && s.sessionID === result.me.sessionId);
        if (session && result.me.status === "training" && !ctx.routeKey.startsWith("hub/") && session.groupPlanRevision < result.revision && !session.endedAt) {
          ctx.store.update(s => mergeGroupPlan(s,s.sessions.find(x => x.sessionID === session.sessionID),result,list.catalog,ctx.exercises));
          if (ctx.routeKey === "session/" + session.sessionID && !document.querySelector("#modal")?.open) ctx.render();
        }
        if (session && ["training","finished"].includes(result.me.status)) {
          const currentSession = ctx.store.state.sessions.find(s => s.sessionID === session.sessionID);
          const payload = groupProgress(ctx.store.state,currentSession,result,list.catalog);
          const signature = JSON.stringify(payload);
          if (published.get(session.sessionID)?.signature !== signature) {
            const updated = await ctx.cloud.socialCommand("group_sync", { id: gid, ...payload });
            if (current !== epoch) return;
            published.set(session.sessionID,{
              status: payload.status,
              signature: JSON.stringify({...payload,memberRevision:updated.me?.revision ?? payload.memberRevision}),
            });
            if (updated.id) group = updated;
          }
        } else if (session && ["left","declined"].includes(result.me.status)) published.set(session.sessionID,{status:session.cancelledAt?"left":session.endedAt?"finished":"training"});
      } else if (routeId) {
        group = null;
        throw Error("This group is unavailable.");
      } else if (linked) published.set(linked.sessionID,{status:linked.cancelledAt?"left":linked.endedAt?"finished":"training"});
      error = null;
    } catch (e) {
      if (current !== epoch) return;
      error = e.message;
      // A revoked group must disappear from the cached view.
      if (/unavailable|permission/i.test(error)) group = null;
    } finally {
      if (current === epoch) {
        busy = false;
        renderPending = renderPending || force || before !== JSON.stringify([list,group,error]);
        if (renderPending && canRender()) {
          renderPending = false;
          ctx.render();
        }
      }
    }
  }
  async function command(cmd,payload) {
    reset();
    if (!navigator.onLine) throw Error("Reconnect to make group changes.");
    const current = epoch;
    const response = await ctx.cloud.socialCommand(cmd,payload);
    if (current !== epoch) throw Error("Your account changed.");
    if (response.id && response.me) group = response;
    return response;
  }
  return { reset, refresh, command,
    get list() { reset(); return list; },
    get group() { reset(); return group; },
    get error() { reset(); return error; },
  };
}
