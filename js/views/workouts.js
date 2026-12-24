import { recordRoutineStart } from "../routine-period.js";
import { pendingWorkoutDrafts, workoutDraftSignature, finishWorkout } from "../workout-completion.js";
import { todayPlan } from "../schedule.js";
import { scheduleMarkup } from "./routine-schedule.js";
import { moveSessionBlock, openSessionEditor } from "../session-editor.js";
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
      `<a class="secondary" href="#routines">Manage routines</a>`,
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
        const selectedRoutine = ctx.routines.find((r) =>
          r.templateIDs.includes(b.dataset.start),
        );
        const plan = todayPlan(selectedRoutine, ctx.store.state.sessions);
        const session = {
          scheduleMode:
            plan.workout?.id === b.dataset.start ? plan.mode : "manual",
          sessionID: uid(),
          templateName: ctx.templates.find((t) => t.id === b.dataset.start)
            .name,
          templateID: b.dataset.start,
          routineID:
            ctx.routines.find((r) => r.templateIDs.includes(b.dataset.start))
              ?.id || ctx.store.state.routine,
          templateSnapshot: structuredClone(
            ctx.templates.find((t) => t.id === b.dataset.start),
          ),
          startedAt: now(),
          endedAt: null,
        };
        ctx.store.update((s) => {
          recordRoutineStart(s, session.routineID, session.startedAt);
          s.sessions.push(session);
        });
        location.hash = "#session/" + encodeURIComponent(session.sessionID);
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
  return (
    heading(
      "WORKOUT IN PROGRESS",
      s.templateName,
      `${done} of ${blocks.length} blocks completed or skipped · ${sessionSets(ctx.store.state, id).length} saved sets`,
      `<div class="actions"><button class="secondary" id="edit-session">Edit workout</button><button class="quiet" id="cancel-workout">Cancel workout</button><button class="danger" id="end-workout">Finish workout</button></div>`,
    ) +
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
        "You can finish this open session. Cardio and group tracking were placeholders in the original app.",
      )
    }</div>`
  );
}
const blockIcons = {
  alternate: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>',
  skip: '<path d="m6 5 10 7-10 7zM19 5v14"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
};
function blockButton(icon, label, attributes, disabled) {
  return `<button type="button" class="block-control block-control-${icon}" ${attributes} aria-label="${esc(label)}" title="${esc(label)}"${disabled ? " disabled" : ""}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${blockIcons[icon]}</svg></button>`;
}
function sessionBlock({ id, block, index, count, status, replacement, names, skip }) {
  const single = block.kind === "singleExercise";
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
        <h2>${single ? `<a href="${exerciseLink(names[0])}">${esc(title)}</a>` : esc(title)}</h2>
        <span class="block-status">${status}</span>
        ${subtitle ? `<p>${esc(subtitle)}</p>` : ""}
        ${single ? "" : `<div class="exercise-choices">${names.map((name) => `<a class="secondary" href="${exerciseLink(name)}">${esc(name)}</a>`).join("")}</div>`}
        ${skip ? `<p>${esc(skip.reason || "Skipped for this session")}${skip.note ? ": " + esc(skip.note) : ""}</p><button type="button" class="quiet" data-unskip="${blockID}">Undo skip</button>` : ""}
        ${replacement && !complete ? `<button type="button" class="quiet" data-reset="${blockID}">Clear alternate</button>` : ""}
      </div>
      <div class="block-controls">
        ${blockButton("alternate", "Choose an alternative for " + title, `data-alternate="${blockID}"`, locked || block.kind === "circuit")}
        ${blockButton("skip", "Skip " + title, `data-skip="${blockID}"`, locked)}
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
  const activeBlock = (state, blockID) => {
    const current = state.sessions.find((entry) => entry.sessionID === id);
    if ((ctx.cloud?.account?.id || "device") !== owner || !current || current.endedAt)
      throw Error("This workout is no longer active.");
    const block = blocksFor(sessionTemplate(current, templates), ctx.exercises)
      .find((entry) => entry.id === blockID);
    if (!block || ["Completed", "Skipped"].includes(blockStatus(state, id, block)))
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
  const edit = document.querySelector("#edit-session");
  if (edit) edit.onclick = () => openSessionEditor(ctx, id);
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
        location.hash = "#history/" + encodeURIComponent(id);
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
  document.querySelectorAll("[data-unskip]").forEach(
    (b) =>
      (b.onclick = () => {
        ctx.store.update((state) => {
          state.skips = state.skips.filter(
            (x) => x.sessionID !== id || x.templateItemID !== b.dataset.unskip,
          );
        });
        ctx.render();
      }),
  );
  document.querySelectorAll("[data-reset]").forEach(
    (b) =>
      (b.onclick = () => {
        ctx.store.update((state) => {
          state.replacements = state.replacements.filter(
            (x) => x.sessionID !== id || x.templateItemID !== b.dataset.reset,
          );
        });
        ctx.render();
      }),
  );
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
