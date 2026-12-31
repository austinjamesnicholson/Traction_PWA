import { parseWorkoutTarget, workoutTargetField } from "../workout-timer.js";
import { recordRoutineStart } from "../routine-period.js";
import { pendingWorkoutDrafts, workoutDraftSignature, finishWorkout } from "../workout-completion.js";
import { todayPlan } from "../schedule.js";
import { scheduleMarkup } from "./routine-schedule.js";
import { appendSessionExercise, moveSessionBlock, sessionEditDraft } from "../session-editor.js";
import { pickExercise } from "./exercise-picker.js";
import { SKIP_REASONS } from "../model.js";
import { heading, esc, empty, modal, notify } from "../ui.js";
import {
  uid,
  now,
  blocksFor,
  blockStatus,
  replaceBlock,
  skipBlock,
  sessionSets,
  cancelWorkout,
} from "../model.js";
import { workoutCard, bindWorkoutPreviews } from "./workout-card.js";
import { sessionTemplate, DAYS, SHOW_ROUTINE_SCHEDULE } from "../routines.js";
export function workouts(ctx) {
  const { store, templates, routines } = ctx;
  const routine =
    routines.find((r) => r.id === store.state.routine) || routines[0];
  const active = store.state.sessions.filter((s) => !s.endedAt);
  const plan = todayPlan(routine, store.state.sessions);
  return (
    heading(
      "YOUR NEXT SESSION",
      "Let’s get to work.",
      routine
        ? routine.name + " · " + routine.subtitle
        : "Create a routine to choose your workouts.",
      `<div class="actions"><a class="secondary" href="#routines">Manage routines</a><a class="secondary" href="#friends">Group workouts</a></div>`,
    ) +
    active
      .map(
        (s) =>
          `<a class="resume-banner" href="#session/${encodeURIComponent(s.sessionID)}"><span>◷ <strong>${esc(s.templateName)}</strong> is in progress</span><span>Resume workout</span></a>`,
      )
      .join("") +
    (routine?.custom
      ? `<section class="card"><h2>Today’s plan</h2><p>${plan.mode === "rest" ? "Rest day · no workout scheduled. You may still choose a workout manually below." : `${plan.mode === "fixed" ? "Fixed" : "Flexible"} · ${esc(plan.workout?.name || "No workout available")}`}</p>${plan.workout ? `<button class="primary" data-start="${esc(plan.workout.id)}">Start planned workout</button>` : ""}<details><summary>Weekly schedule</summary>${scheduleMarkup(routine)}</details></section>`
      : "") +
    `${!routine ? `<section class="card"><p>No saved routines yet.</p><a class="primary" href="#routines/new">New routine</a></section>` : ""}<div class="workout-selection-grid">${templates
      .filter((t) => routine?.templateIDs.includes(t.id))
      .map((t) => workoutCard(t, ctx.exercises, routine.name))
      .join(
        "",
      )}</div><details class="card other-workouts"><summary>Other workout templates</summary><div class="workout-selection-grid">${templates
      .filter((t) => !routine?.templateIDs.includes(t.id))
      .map((t) =>
        workoutCard(
          t,
          ctx.exercises,
          routines.find((r) => r.templateIDs.includes(t.id))?.name,
        ),
      )
      .join("")}</div></details>`
  );
}
export function bindWorkouts(ctx) {
  bindWorkoutPreviews();
  document.querySelectorAll("[data-start]").forEach(
    (b) =>
      (b.onclick = () => {
        if (ctx.store.state.sessions.some((s) => !s.endedAt)) {
          notify(
            "Resume and finish your current workout before starting another.",
          );
          return;
        }
        const owner = ctx.cloud?.account?.id || "device";
        const templateID = b.dataset.start;
        const template = ctx.templates.find(t => t.id === templateID);
        if (!template) return;
        modal("Start " + template.name, workoutTargetField(), (data) => {
          const durationTargetMinutes = parseWorkoutTarget(data.get("durationTargetMinutes"));
          const sessionID = uid();
          ctx.store.update(state => {
            if ((ctx.cloud?.account?.id || "device") !== owner)
              throw Error("Your account changed. Reopen the workout.");
            if (state.sessions.some(s => !s.endedAt))
              throw Error("Resume and finish your current workout before starting another.");
            const currentTemplate = ctx.templates.find(t => t.id === templateID);
            if (!currentTemplate) throw Error("This workout is no longer available.");
            const selectedRoutine = ctx.routines.find(r => r.templateIDs.includes(templateID));
            const plan = todayPlan(selectedRoutine, state.sessions);
            const session = {
              scheduleMode: plan.workout?.id === templateID ? plan.mode : "manual",
              sessionID,
              templateName: currentTemplate.name,
              templateID,
              routineID: selectedRoutine?.id || state.routine,
              templateSnapshot: structuredClone(currentTemplate),
              startedAt: now(),
              endedAt: null,
              durationTargetMinutes,
            };
            recordRoutineStart(state, session.routineID, session.startedAt);
            state.sessions.push(session);
          });
          location.hash = "#session/" + encodeURIComponent(sessionID);
        }, "Start workout");
      }),
  );
}
export function session(ctx, id) {
  const s = ctx.store.state.sessions.find((s) => s.sessionID === id);
  if (!s) return empty("Workout not found");
  if (s.endedAt)
    return empty(
      s.cancelledAt ? "This workout was canceled" : "This workout is complete",
      "Open History to review or correct its saved sets.",
    );
  const template = sessionTemplate(s, [
    ...ctx.templates,
    ...(ctx.builtinTemplates || []),
  ]);
  const blocks = blocksFor(template, ctx.exercises);
  const done = blocks.filter((b) =>
    ["Completed", "Skipped"].includes(blockStatus(ctx.store.state, id, b)),
  ).length;
  const group = s.groupID && ctx.social?.group?.id === s.groupID ? ctx.social.group : null;
  const groupSummary = group
    ? `<p>${group.closed ? "Group closed" : group.members.filter(m => m.status === "training").length + " training"} · Shared plan version ${group.revision}</p>`
    : "";
  const groupCard = s.groupID
    ? `<section class="card"><h2>Group plan</h2><p>Your sets are private. Visit the group lobby to see the latest shared plan and progress.</p>${groupSummary}<a class="secondary" href="#group/${esc(s.groupID)}">Open group lobby</a></section>`
    : "";
  return (
    heading(
      "WORKOUT IN PROGRESS",
      s.templateName,
      `${done} of ${blocks.length} blocks completed or skipped · ${sessionSets(ctx.store.state, id).length} saved sets`,
      `<div class="actions session-actions"><button class="secondary" id="end-workout">Complete workout</button><button class="danger" id="cancel-workout">Cancel workout</button></div>`,
    ) +
    groupCard +
    `<div class="progress-track"><span style="width:${blocks.length ? (done / blocks.length) * 100 : 0}%"></span></div><div class="session-list">${
      blocks
        .map((b, i) => {
          const status = blockStatus(ctx.store.state, id, b);
          const replacement = ctx.store.state.replacements.find(
            (r) => r.sessionID === id && r.templateItemID === b.id,
          );
          const names = replacement
            ? [replacement.replacementExerciseName]
            : b.exercises;
          const skip = ctx.store.state.skips.find(
            (r) => r.sessionID === id && r.templateItemID === b.id,
          );
          return sessionBlock({ id, block: b, index: i, count: blocks.length, status, replacement, names, skip });
        })
        .join("") ||
      empty(
        "No matching exercises yet",
        s.groupID ? "Open the group lobby to add shared exercises, or add an exercise for your own workout below." : "You can add an exercise to this session or finish it.",
      )
    }</div><button type="button" class="secondary session-add-exercise" id="session-add-exercise" ${blocks.length >= 40 ? "disabled" : ""}>+ Add exercise</button>`
  );
}
const blockIcons = {
  up: '<path d="m3 16 9-8 9 8z"/>',
  down: '<path d="m3 8 9 8 9-8z"/>',
};
function blockButton(icon, label, attributes, disabled = false) {
  const graphic = blockIcons[icon]
    ? `<svg viewBox="0 0 24 24" width="28" height="28" stroke="currentColor" aria-hidden="true">${blockIcons[icon]}</svg>`
    : `<img src="./icons/button${icon}.svg" width="48" height="32" alt="">`;
  return `<button type="button" class="block-control" ${attributes} aria-label="${esc(label)}" title="${esc(label)}"${disabled ? " disabled" : ""}>${graphic}</button>`;
}
function sessionBlock({ id, block, index, count, status, replacement, names, skip }) {
  const single = names.length === 1 && (replacement || block.kind !== "circuit");
  const complete = status === "Completed";
  const locked = complete || Boolean(skip);
  const title = single ? names[0] : block.title;
  const subtitle = replacement ? "Alternate for " + block.title : block.subtitle;
  const blockID = esc(block.id);
  const exerciseLink = (name) => `#hub/${encodeURIComponent(id)}/${encodeURIComponent(name)}`;
  return `<div class="session-block-row">
    <article class="card block ${complete ? "completed" : skip ? "skipped" : replacement ? "swapped" : ""}">
      <span class="block-index" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
      <div class="block-content">
        <h2>${single ? `<a class="block-log-link" href="${exerciseLink(names[0])}">${esc(title)}</a>` : esc(title)}</h2>
        <span class="block-status">${status}</span>
        ${subtitle ? `<p>${esc(subtitle)}</p>` : ""}
        ${single ? "" : `<div class="exercise-choices">${names.map((name) => `<a class="secondary" href="${exerciseLink(name)}">${esc(name)}</a>`).join("")}</div>`}
        ${skip ? `<p>${esc(skip.reason || "Skipped for this session")}${skip.note ? ": " + esc(skip.note) : ""}</p>` : ""}
      </div>
      <div class="block-controls">
        ${replacement && !locked
          ? blockButton("UndoReplace", "Undo replacement for " + title, `data-reset="${blockID}"`)
          : blockButton("Replace", "Choose an alternative for " + title, `data-alternate="${blockID}"`, locked || block.kind === "circuit")}
        ${skip && !complete
          ? blockButton("UndoSkip", "Undo skip for " + title, `data-unskip="${blockID}"`)
          : blockButton("Skip", "Skip " + title, `data-skip="${blockID}"`, locked)}
      </div>
    </article>
    <div class="block-order">
      ${blockButton("up", "Move " + title + " up", `data-block-move="-1" data-block-id="${blockID}"`, index === 0)}
      ${blockButton("down", "Move " + title + " down", `data-block-move="1" data-block-id="${blockID}"`, index === count - 1)}
    </div>
  </div>`;
}
export function bindSession(ctx, id) {
  const s = ctx.store.state.sessions.find((s) => s.sessionID === id);
  if (!s || s.endedAt) return;
  const blocks = blocksFor(
    sessionTemplate(s, [...ctx.templates, ...(ctx.builtinTemplates || [])]),
    ctx.exercises,
  );
  const find = (b) => blocks.find((x) => x.id === b);
  const owner = ctx.cloud?.account?.id || "device";
  const templates = [...ctx.templates, ...(ctx.builtinTemplates || [])];
  const activeBlock = (state, blockID, { allowSkipped = false } = {}) => {
    const current = state.sessions.find((entry) => entry.sessionID === id);
    if ((ctx.cloud?.account?.id || "device") !== owner || !current || current.endedAt)
      throw Error("This workout is no longer active.");
    const block = blocksFor(sessionTemplate(current, templates), ctx.exercises)
      .find((entry) => entry.id === blockID);
    const status = block && blockStatus(state, id, block);
    if (!block || status === "Completed" || (status === "Skipped" && !allowSkipped))
      throw Error("This block has changed and is no longer available.");
    return [current, block];
  };
  document.querySelectorAll("[data-block-move]").forEach((button) => {
    button.onclick = () => {
      if (button.disabled || (ctx.cloud?.account?.id || "device") !== owner) return;
      const { blockId, blockMove } = button.dataset;
      try {
        ctx.store.update((state) =>
          moveSessionBlock(state, id, blockId, Number(blockMove), templates, ctx.exercises),
        );
        ctx.render();
        const controls = [...document.querySelectorAll("[data-block-move]")]
          .filter((control) => control.dataset.blockId === blockId && !control.disabled);
        (controls.find((control) => control.dataset.blockMove === blockMove) || controls[0])
          ?.focus({ preventScroll: true });
      } catch (error) {
        notify(error.message);
      }
    };
  });
  const cancel = document.querySelector("#cancel-workout");
  if (cancel)
    cancel.onclick = () => {
      const dialog = modal(
        "Cancel this workout?",
        "<p>This will not count as a completed workout or advance your routine. Saved sets and notes stay in History. Unsaved set drafts for this workout will be discarded.</p>",
        () => {
          if ((ctx.cloud?.account?.id || "device") !== owner)
            throw Error("Your account changed. Reopen the workout.");
          ctx.store.update((state) => cancelWorkout(state, id));
          location.hash = "#workouts";
          ctx.render();
          notify("Workout canceled.");
        },
        "Cancel workout",
      );
      const keep = dialog?.querySelector(".actions [data-close]");
      if (keep) keep.textContent = "Keep workout";
    };
  const add = document.querySelector("#session-add-exercise");
  if (add) add.onclick = () => {
    if (add.disabled || (ctx.cloud?.account?.id || "device") !== owner) return;
    const current = ctx.store.state.sessions.find((entry) => entry.sessionID === id);
    if (!current || current.endedAt) return;
    const workout = sessionEditDraft(current, templates, ctx.exercises);
    pickExercise(ctx, {
      workout,
      excludedNames: ctx.store.state.replacements.filter((entry) => entry.sessionID === id)
        .map((entry) => entry.replacementExerciseName),
      onPick: (name) => {
        if ((ctx.cloud?.account?.id || "device") !== owner)
          throw Error("Your account changed. Reopen the workout.");
        ctx.store.update((state) => appendSessionExercise(state, id, name, templates, ctx.exercises));
        ctx.render();
      },
    });
  };
  document.querySelector("#end-workout").onclick = () => {
    if ((ctx.cloud?.account?.id || "device") !== owner) return;
    const pending = pendingWorkoutDrafts(ctx.store.state, id);
    const expectedDrafts = workoutDraftSignature(ctx.store.state, id);
    modal(
      pending.length ? "Unsaved exercise changes" : "Finish this workout?",
      `<p>Saved sets, skip notes, and alternates will stay in your history.</p>${pending.length ? `<p>These exercises have unsaved changes. Open an exercise to review and save them, or discard these changes and finish.</p><ul>${pending.map((d) => `<li><a href="#hub/${encodeURIComponent(id)}/${encodeURIComponent(d.exerciseName)}">${esc(d.exerciseName)}</a></li>`).join("")}</ul><p>Discarding leaves your already saved sets unchanged, including sets removed only from a draft.</p>` : ""}`,
      () => {
        ctx.store.update((state) => {
          if ((ctx.cloud?.account?.id || "device") !== owner)
            throw Error("Your account changed. Reopen the workout.");
          finishWorkout(state, id, { discardDrafts: pending.length > 0, expectedDrafts });
        });
        location.hash = "#recap/" + encodeURIComponent(id);
        notify("Workout completed. Nice work.");
      },
      pending.length ? "Discard drafts & finish" : "Finish workout",
    );
  };
  document.querySelectorAll("[data-skip]").forEach(
    (b) =>
      (b.onclick = () =>
        !b.disabled && modal(
          "Skip " + find(b.dataset.skip).title,
          `<fieldset class="skip-reasons"><legend>Why skip this block?</legend>${SKIP_REASONS.map((r) => `<label><input type="radio" name="reason" value="${esc(r)}" required>${esc(r)}</label>`).join("")}</fieldset><label>Optional note<textarea name="note" maxlength="2000" placeholder="What changed today?"></textarea></label>`,
          (data) => {
            ctx.store.update((state) => {
              const [current, block] = activeBlock(state, b.dataset.skip);
              skipBlock(
                state,
                current,
                block,
                data.get("note").trim(),
                data.get("reason"),
              );
            });
            ctx.render();
          },
          "Skip block",
        )),
  );
  for (const [action, field] of [["unskip", "skips"], ["reset", "replacements"]]) {
    document.querySelectorAll(`[data-${action}]`).forEach((button) => {
      button.onclick = () => {
        const blockID = button.dataset[action];
        try {
          ctx.store.update((state) => {
            activeBlock(state, blockID, { allowSkipped: action === "unskip" });
            const matches = (entry) => entry.sessionID === id && entry.templateItemID === blockID;
            const replacement = action === "reset" && state.replacements.find(matches);
            if (replacement && pendingWorkoutDrafts(state, id).some(
              (draft) => draft.exerciseName === replacement.replacementExerciseName,
            )) throw Error("Save or discard the alternate exercise’s draft before undoing the replacement.");
            state[field] = state[field].filter((entry) => !matches(entry));
          });
          ctx.render();
        } catch (error) {
          notify(error.message);
        }
      };
    });
  }
  document.querySelectorAll("[data-alternate]").forEach(
    (b) =>
      (b.onclick = () => {
        if (b.disabled) return;
        const block = find(b.dataset.alternate),
          originals = ctx.exercises.filter((e) =>
            block.exercises.includes(e.name),
          );
        const muscles = new Set(
          originals
            .flatMap((e) => [e.majorMuscle, e.minorMuscle])
            .filter(Boolean),
        );
        const preferredTypes = new Set(originals.map((e) => e.type));
        const all = ctx.exercises.filter(
          (e) =>
            (preferredTypes.size
              ? preferredTypes.has(e.type)
              : e.type ===
                sessionTemplate(s, [
                  ...ctx.templates,
                  ...(ctx.builtinTemplates || []),
                ]).exerciseType) && !block.exercises.includes(e.name),
        );
        const recommended = all.filter(
          (e) => muscles.has(e.majorMuscle) || muscles.has(e.minorMuscle),
        );
        const options = (list) =>
          list
            .map(
              (e) => `<option value="${esc(e.name)}">${esc(e.name)}</option>`,
            )
            .join("");
        modal(
          "Choose an alternate",
          `<p>This changes only this workout.</p><label>Replacement exercise<select name="exercise" required>${recommended.length ? `<optgroup label="Recommended · matching muscles">${options(recommended)}</optgroup>` : ""}<optgroup label="Other exercises">${options(all.filter((e) => !recommended.includes(e)))}</optgroup></select></label>`,
          (data) => {
            if (!all.length)
              throw new Error("No alternate exercises available.");
            ctx.store.update((state) => {
              const [current, currentBlock] = activeBlock(state, b.dataset.alternate);
              replaceBlock(state, current, currentBlock, data.get("exercise"));
            });
            ctx.render();
          },
          "Use alternate",
        );
      }),
  );
}
