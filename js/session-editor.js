import { blocksFor, uid, sessionSets } from "./model.js";
import { exerciseDraftHasChanges } from "./exercise-log.js";
import { sessionTemplate, validateTemplate, routineEqual } from "./routines.js";
import { esc, modal, notify } from "./ui.js";

export function sessionEditDraft(session, templates, exercises) {
  if (!session || session.endedAt)
    throw Error("Only an active workout can be edited.");
  const source = sessionTemplate(session, templates);
  if (!source || session.endedAt)
    throw Error("Only an active workout can be edited.");
  return {
    ...structuredClone(source),
    id: "custom-session-" + session.sessionID,
    items: structuredClone(blocksFor(source, exercises)),
  };
}
export function moveSessionBlock(state, id, blockID, offset, templates, exercises) {
  if (offset !== -1 && offset !== 1) return false;
  const session = state.sessions.find((entry) => entry.sessionID === id);
  const draft = sessionEditDraft(session, templates, exercises);
  const index = draft.items.findIndex((block) => block.id === blockID);
  const target = index + offset;
  if (index < 0 || target < 0 || target >= draft.items.length) return false;
  [draft.items[index], draft.items[target]] = [draft.items[target], draft.items[index]];
  saveSessionEdit(state, id, draft, exercises, JSON.stringify(session.templateSnapshot || null));
  return true;
}
export function saveSessionEdit(state, id, draft, exercises, expected) {
  const session = state.sessions.find((s) => s.sessionID === id);
  if (!session || session.endedAt)
    throw Error("This workout is no longer active.");
  if (!routineEqual(session.templateSnapshot || null, JSON.parse(expected)))
    throw Error(
      "This workout changed elsewhere. Reopen the editor to keep those changes.",
    );
  validateTemplate(draft, exercises);
  const keptNames = new Set(draft.items.flatMap((b) => b.exercises));
  for (const r of state.replacements)
    if (
      r.sessionID === id &&
      draft.items.some((b) => b.id === r.templateItemID)
    )
      keptNames.add(r.replacementExerciseName);
  if (
    Object.keys(state.drafts).some(
      (key) =>
        key.startsWith(id + "|") && !keptNames.has(key.slice(id.length + 1)) &&
        exerciseDraftHasChanges(state.drafts[key], sessionSets(state, id, key.slice(id.length + 1))),
    )
  )
    throw Error("Save or discard exercise drafts before removing their block.");
  const removed = (session.templateSnapshot?.items || []).filter(
    (b) => !draft.items.some((next) => next.id === b.id),
  );
  for (const block of removed) {
    const names = [
      ...block.exercises,
      ...state.replacements
        .filter((r) => r.sessionID === id && r.templateItemID === block.id)
        .map((r) => r.replacementExerciseName),
    ];
    if (names.some((name) => state.drafts[id + "|" + name] &&
      exerciseDraftHasChanges(state.drafts[id + "|" + name], sessionSets(state, id, name))))
      throw Error(
        "Save or discard exercise drafts before removing their block.",
      );
  }
  for (const key of Object.keys(state.drafts))
    if (key.startsWith(id + "|") && !keptNames.has(key.slice(id.length + 1)))
      delete state.drafts[key];
  session.templateSnapshot = structuredClone(draft);
}
export function openSessionEditor(ctx, id) {
  const owner = ctx.cloud?.account?.id || "device",
    session = ctx.store.state.sessions.find((s) => s.sessionID === id);
  const expected = JSON.stringify(session?.templateSnapshot || null),
    draft = sessionEditDraft(
      session,
      [...ctx.templates, ...(ctx.builtinTemplates || [])],
      ctx.exercises,
    );
  const dialog = modal(
    "Edit this workout",
    '<p>These changes apply <strong>only to this workout</strong>. To make permanent changes, edit the routine.</p><p class="fine-print">Removing a block keeps its saved sets and notes in History.</p><div id="session-edit-blocks"></div><label>Add an exercise<select id="session-add-choice"></select></label><button type="button" class="secondary" id="session-add-block">Add exercise block</button>',
    () => {
      if ((ctx.cloud?.account?.id || "device") !== owner)
        throw Error("Your account changed. Reopen the workout editor.");
      ctx.store.update((state) =>
        saveSessionEdit(state, id, draft, ctx.exercises, expected),
      );
      ctx.render();
      notify("Changes saved for this workout only.");
    },
    "Save workout changes",
  );
  function draw() {
    dialog.querySelector("#session-edit-blocks").innerHTML =
      draft.items
        .map(
          (block, i) =>
            `<div class="session-edit-row"><span>${i + 1}. ${esc(block.exercises.join(" / "))}</span><div><button type="button" class="quiet" data-session-up="${i}" ${i === 0 ? "disabled" : ""} aria-label="Move block ${i + 1} up">↑</button><button type="button" class="quiet" data-session-down="${i}" ${i === draft.items.length - 1 ? "disabled" : ""} aria-label="Move block ${i + 1} down">↓</button><button type="button" class="quiet" data-session-remove="${i}" aria-label="Remove block ${i + 1}">Remove</button></div></div>`,
        )
        .join("") || "<p>No exercise blocks. Add one below.</p>";
    const used = new Set(draft.items.flatMap((b) => b.exercises)),
      available = ctx.exercises.filter((e) => !used.has(e.name));
    dialog.querySelector("#session-add-choice").innerHTML = available
      .map((e) => `<option value="${esc(e.name)}">${esc(e.name)}</option>`)
      .join("");
    dialog.querySelector("#session-add-block").disabled =
      !available.length || draft.items.length >= 40;
    for (const action of ["up", "down", "remove"])
      dialog.querySelectorAll(`[data-session-${action}]`).forEach((button) => {
        button.onclick = () => {
          const index = Number(button.getAttribute(`data-session-${action}`));
          if (action === "remove") draft.items.splice(index, 1);
          else {
            const target = index + (action === "up" ? -1 : 1);
            [draft.items[index], draft.items[target]] = [
              draft.items[target],
              draft.items[index],
            ];
          }
          draw();
        };
      });
  }
  dialog.querySelector("#session-add-block").onclick = () => {
    const name = dialog.querySelector("#session-add-choice").value;
    if (
      !ctx.exercises.some((e) => e.name === name) ||
      draft.items.some((b) => b.exercises.includes(name)) ||
      draft.items.length >= 40
    )
      return;
    draft.items.push({
      id: "block-" + uid(),
      title: name,
      subtitle: "",
      kind: "singleExercise",
      exercises: [name],
    });
    draw();
  };
  draw();
}
