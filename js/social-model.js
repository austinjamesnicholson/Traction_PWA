import { uid, blocksFor, blockStatus, sessionSets } from "./model.js";
import { summarizeSession } from "./analytics/session-summary.js";

export function sharedPlan(template, exercises, catalog) {
  if (!template) return [];
  const byName = new Map(catalog.map(e => [e.name, e.id]));
  return blocksFor(template, exercises).map(block => ({
    id: uid(), kind: block.kind,
    exercises: block.exercises.map(name => {
      const id = byName.get(name);
      if (!id) throw Error(name + " is not in the shared exercise library.");
      return id;
    }),
  }));
}
export function groupTemplate(group, catalog, personalCatalog) {
  const names = new Map(catalog.map(e => [e.id, e.name]));
  return {
    id: "custom-group-" + group.id, name: group.title,
    subtitle: "Group workout", exerciseType: "Full Body",
    items: group.plan.map(block => {
      const exercises = block.exercises.map(id => {
        const name = names.get(id);
        if (!name || !personalCatalog.some(e => e.name === name))
          throw Error("A shared exercise is unavailable on this device. Update Traction and retry.");
        return name;
      });
      return { id: block.id, kind: block.kind, exercises, title: exercises.join(" / ").slice(0,160), subtitle: "" };
    }),
  };
}
export function groupSession(state, group, catalog, exercises) {
  const existing = state.sessions.find(s => s.sessionID === group.me.sessionId);
  if (existing) return existing;
  if (state.sessions.some(s => !s.endedAt)) throw Error("Finish your current workout before joining.");
  if (group.me.status !== "training" || !group.me.startedAt) throw Error("Start the workout from the group lobby.");
  const template = groupTemplate(group, catalog, exercises);
  const session = {
    sessionID: group.me.sessionId, templateID: template.id, templateName: template.name,
    templateSnapshot: template, startedAt: group.me.startedAt, endedAt: null,
    groupID: group.id, groupPlanRevision: group.revision, scheduleMode: "manual",
  };
  state.sessions.push(session);
  return session;
}
function protectedBlock(state, session, block) {
  if (blockStatus(state, session.sessionID, block) !== "Ready") return true;
  return block.exercises.some(name => (state.drafts[session.sessionID + "|" + name] || []).length);
}
export function mergeGroupPlan(state, session, group, catalog, exercises) {
  if (session.endedAt || session.groupPlanRevision >= group.revision) return false;
  const incoming = groupTemplate(group, catalog, exercises).items;
  const previous = session.templateSnapshot.items;
  const incomingIds = new Set(incoming.map(b => b.id));
  const retained = previous.filter(b => protectedBlock(state, session, b) || !incomingIds.has(b.id));
  const retainedById = new Map(retained.map(b => [b.id, b]));
  const reservedNames = new Set([
    ...retained.flatMap(b => b.exercises),
    ...state.replacements.filter(r => r.sessionID === session.sessionID &&
      retainedById.has(r.templateItemID)).map(r => r.replacementExerciseName),
  ]);
  const next = incoming.flatMap(b => {
    if (retainedById.has(b.id)) return [retainedById.get(b.id)];
    if (b.exercises.some(name => reservedNames.has(name))) return [];
    return [b];
  });
  // Keep locally added blocks and any locally worked block removed remotely.
  next.push(...retained.filter(b => !incomingIds.has(b.id)));
  session.templateSnapshot.items = next;
  session.groupPlanRevision = group.revision;
  return true;
}
function comparableSummary(sets) {
  const latest = sets.filter(s => s.setType === "working").at(-1);
  if (!latest) return null;
  const rows = sets.filter(s => s.exerciseName === latest.exerciseName);
  const working = rows.filter(s => s.setType === "working");
  if (working.length < 2 || working.some(s =>
    !s.setupKey || s.setupKey !== latest.setupKey || !s.exerciseID ||
    !s.weightUnit || s.effortModel !== "rir-v1" || s.resistanceMode !== "external" ||
    s.qualityFlags?.length)) return null;
  if (rows.some(s => s.setType === "dropSet" &&
    Date.parse(s.timestamp) < Date.parse(latest.timestamp))) return null;
  let summary;
  try { summary = summarizeSession(rows); } catch { return null; }
  if (summary.eligibleSetCount !== working.length || !Number.isFinite(summary.finalStrengthRetention)) return null;
  return summary;
}
export function relativeTrend(sets) {
  const summary = comparableSummary(sets);
  if (!summary) return "insufficient";
  const ratio = summary.finalStrengthRetention;
  return ratio >= 95 ? "stable" : ratio >= 85 ? "moderate" : "substantial";
}
// Only shared plan exercises and rounded, normalized values leave the journal.
export function groupRetentionSeries(state, session, group, catalog = []) {
  const sets = sessionSets(state, session.sessionID);
  const series = {};
  const ids = new Set(group.plan.flatMap(block => block.exercises));
  for (const exercise of catalog.filter(e => ids.has(e.id))) {
    const summary = comparableSummary(sets.filter(s => s.exerciseName === exercise.name));
    if (!summary) continue;
    const values = summary.points.filter(p => p.eligible)
      .slice(0, 20).map(p => Math.round(p.strengthRetention / 5) * 5);
    if (values.length >= 2 && values.every(v => Number.isFinite(v) && v >= 0 && v <= 300)) {
      series[exercise.id] = values;
    }
    if (Object.keys(series).length >= 40) break;
  }
  return series;
}
export function groupProgress(state, session, group, catalog = []) {
  const ids = new Set(group.plan.map(b => b.id));
  const blocks = session.templateSnapshot.items.filter(b => ids.has(b.id));
  return {
    revision: group.revision, memberRevision: group.me.revision,
    progress: group.me.shareProgress ? blocks.filter(b => blockStatus(state,session.sessionID,b) === "Completed").length : 0,
    relative: group.me.shareRelative ? relativeTrend(sessionSets(state,session.sessionID)) : null,
    ...(group.me.shareChart ? { retention: groupRetentionSeries(state,session,group,catalog) } : {}),
    protectedIds: blocks.filter(b => protectedBlock(state,session,b)).map(b => b.id),
    status: session.cancelledAt ? "left" : session.endedAt ? "finished" : "training",
  };
}
