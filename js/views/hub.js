import {
  weightUnit,
  weightText,
  inputWeight,
  toPounds,
  fromPounds,
  setPounds,
} from "../display-settings.js";
import { metadataOf, EFFORT_MODEL, restBefore } from "../set-metadata.js";
import { savedRecommendation } from "../recommendations.js";
import { setEntry } from "./set-entry.js";
import {
  effortControl,
  effortInput,
  effortLabel,
} from "../training-context.js";
import { heading, esc, date, time, empty, notify, modal } from "../ui.js";
import { uid, sessionSets, previousSets, validSet } from "../model.js";
import { draftRows, newDraft, commitExerciseSets } from "../exercise-log.js";
import { prepareSaveSound, playSaveChime } from "../sounds.js";
import {
  recommendationCard,
  bindRecommendation,
} from "./recommendation-card.js";
import { setupNotesEditor, bindSetupNotes } from "./setup-notes.js";
import { charts } from "../charts.js";
let dirty = false;
export const hasUnsavedChanges = () => dirty;
export const clearDirty = () => {
  dirty = false;
};
const blank = () => newDraft();
export function hub(ctx, id, name) {
  const session = ctx.store.state.sessions.find((s) => s.sessionID === id),
    exercise = ctx.exercises.find((e) => e.name === name);
  if (!session || !exercise || session.endedAt)
    return empty(
      "Exercise log unavailable",
      "Open an exercise from your active workout.",
    );
  const previous = previousSets(ctx.store.state, name, id);
  const saved = sessionSets(ctx.store.state, id, name);
  const key = id + "|" + name;
  ctx.draftKey = key;
  ctx.rows = draftRows(
    structuredClone(
      ctx.store.state.drafts[key] ||
        (saved.length
          ? saved.map((s) => ({
              ...metadataOf(s),
              id: s.setID,
              setID: s.setID,
              weight: setPounds(s),
              reps: s.reps,
              notes: s.notes,
              effort: s.effort ?? null,
              effortScale: s.effortScale || 10,
              setType: s.setType || "working",
            }))
          : [blank()]),
    ),
    saved,
  );
  dirty = Boolean(ctx.store.state.drafts[key]);
  return (
    `<div class="exercise-entry-heading"><a class="entry-back" href="#session/${encodeURIComponent(id)}"><span aria-hidden="true">&#8249;</span> Back</a><h1>${esc(name)}</h1><details class="exercise-guidance" ${savedRecommendation(ctx.store.state, id, name) || previous.length ? "open" : ""}><summary>AI session guidance</summary>${recommendationCard(ctx, id, name)}</details></div>` +
    `    <section class="card logging-card"><div class="section-head"><div><p class="eyebrow">THE WORK HAPPENS HERE</p><h2>Current session</h2></div><span class="badge" id="draft-status">${dirty ? "Draft restored" : "Ready to log"}</span></div><form id="sets-form"><div id="set-rows"></div><p class="form-error" id="set-error" role="alert"></p><div class="actions"><button type="button" id="add-set" class="secondary">＋ Add set</button><button type="button" id="discard" class="quiet">Discard changes</button><button type="submit" class="primary">Save sets</button></div></form><p class="fine-print">Drafts stay on this device until you save or discard them. Use 0 ${weightUnit(ctx.store.state.profile)} for bodyweight sets.</p></section><details class="entry-context"><summary>Your machine setup</summary>${setupNotesEditor(ctx, name)}</details><details class="entry-context"><summary>Previous sets</summary><div class="hub-top"><section class="card"><div class="section-head"><div><p class="eyebrow">YOUR LAST SESSION</p><h2>Previous sets</h2></div><span class="muted">${previous.length ? date(previous[0].timestamp) : ""}</span></div>${previous.length ? `<div class="table-scroll"><table><thead><tr><th>Set</th><th>Weight (${weightUnit(ctx.store.state.profile)})</th><th>Reps</th><th>Notes</th></tr></thead><tbody>${previous.map((s, i) => `<tr><td>${i + 1}</td><td>${weightText(s, ctx.store.state.profile)}</td><td>${s.reps}<small class="set-effort">${esc(effortLabel(s))}</small></td><td>${esc(s.notes) || "—"}</td></tr>`).join("")}</tbody></table></div><button class="quiet" id="copy-previous">Use previous sets as a starting point</button>` : empty("No previous sets", "Your next session will have something to build on.")}</section></div></details>
${charts(
  ctx.store.state.sets.filter((s) => s.exerciseName === name),
  ctx.store.state.profile,
)}`
  );
}
export function bindHub(ctx, id, name) {
  const session = ctx.store.state.sessions.find((s) => s.sessionID === id),
    exercise = ctx.exercises.find((e) => e.name === name);
  if (!session || !exercise || session.endedAt) return;
  bindSetupNotes(ctx, name);
  const rowsNode = document.querySelector("#set-rows");
  const rowState = (row) => {
    const saved = ctx.store.state.sets.find((s) => s.setID === row.setID);
    return !saved
      ? "Unsaved"
      : String(setPounds(saved)) === String(row.weight) &&
          String(saved.reps) === String(row.reps) &&
          saved.notes === row.notes &&
          JSON.stringify(metadataOf(saved)) ===
            JSON.stringify(metadataOf(row)) &&
          String(saved.effort ?? "") === String(row.effort ?? "") &&
          (saved.effortScale || 10) === (row.effortScale || 10) &&
          (saved.setType || "working") === (row.setType || "working")
        ? "Saved"
        : "Modified";
  };
  const persist = () => {
    dirty = true;
    ctx.store.update((s) => {
      s.drafts[ctx.draftKey] = structuredClone(ctx.rows);
    });
    document.querySelector("#draft-status").textContent = "Draft on device";
  };
  function drawRows() {
    const openTiming = new Set(
      [...rowsNode.querySelectorAll(".set-timing[open]")].map(
        (node) => node.closest("[data-row]").dataset.row,
      ),
    );
    rowsNode.innerHTML =
      ctx.rows
        .map((r, i) =>
          setEntry(
            r,
            i,
            rowState(r),
            restBefore(ctx.rows[i - 1], r),
            weightUnit(ctx.store.state.profile),
          ),
        )
        .join("") || '<p class="muted">No rows. Add a set to begin.</p>';
    rowsNode.querySelectorAll(".set-timing").forEach((node) => {
      node.open = openTiming.has(node.closest("[data-row]").dataset.row);
    });
    rowsNode.querySelectorAll("input, select").forEach(
      (input) =>
        (input.oninput = () => {
          const container = input.closest("[data-row]"),
            row = ctx.rows.find((r) => r.id === container.dataset.row);
          if (input.name.startsWith("effort-"))
            Object.assign(row, effortInput(input.value));
          else if (input.name === "qualityReason")
            row.qualityFlags = input.value ? [input.value] : [];
          else if (input.name === "weight")
            row.weight = toPounds(
              input.value,
              weightUnit(ctx.store.state.profile),
            );
          else row[input.name] = input.value;
          const status = container.querySelector("[data-state]");
          status.textContent = rowState(row);
          status.classList.toggle("saved", rowState(row) === "Saved");
          try {
            persist();
            if (input.name.startsWith("effort-"))
              container.querySelector(".legacy-effort")?.remove();
            if (input.name === "qualityReason") drawRows();
            document.querySelector("#set-error").textContent = "";
          } catch (error) {
            document.querySelector("#set-error").textContent = error.message;
          }
        }),
    );
    rowsNode.querySelectorAll("[data-timing]").forEach((button) => {
      button.onclick = () => {
        const row = ctx.rows.find(
          (r) => r.id === button.closest("[data-row]").dataset.row,
        );
        const action = button.dataset.timing;
        if (action === "clear") {
          row.setStartedAt = null;
          row.completedAt = null;
        } else
          row[action === "start" ? "setStartedAt" : "completedAt"] =
            new Date().toISOString();
        persist();
        drawRows();
      };
    });
    rowsNode.querySelectorAll("[data-set-type]").forEach(
      (button) =>
        (button.onclick = () => {
          const row = ctx.rows.find(
            (r) => r.id === button.closest("[data-row]").dataset.row,
          );
          row.setType = button.dataset.setType;
          persist();
          drawRows();
        }),
    );
    rowsNode.querySelectorAll("[data-clear-effort]").forEach(
      (button) =>
        (button.onclick = () => {
          const row = ctx.rows.find(
            (r) => r.id === button.closest("[data-row]").dataset.row,
          );
          row.effort = null;
          row.effortScale = 5;
          row.effortModel = EFFORT_MODEL;
          persist();
          drawRows();
        }),
    );
    rowsNode.querySelectorAll("[data-remove]").forEach(
      (b) =>
        (b.onclick = () => {
          ctx.rows = ctx.rows.filter((r) => r.id !== b.dataset.remove);
          persist();
          drawRows();
        }),
    );
  }
  drawRows();
  bindRecommendation(ctx, id, name);
  document.querySelector("#add-set").onclick = () => {
    ctx.rows.push(newDraft(ctx.rows, sessionSets(ctx.store.state, id, name)));
    persist();
    drawRows();
    rowsNode.querySelector(".set-row:last-child input").focus();
  };
  document.querySelector("#sets-form").onsubmit = (event) => {
    event.preventDefault();
    if (ctx.rows.some((r) => !validSet(r.weight, r.reps))) {
      document.querySelector("#set-error").textContent =
        `Enter a weight of 0–${inputWeight(5000, weightUnit(ctx.store.state.profile))} ${weightUnit(ctx.store.state.profile)} and a whole-number rep count of 1–1,000 for every row.`;
      return;
    }
    try {
      const sound = prepareSaveSound();
      let changed = false;
      ctx.store.update((state) => {
        changed = commitExerciseSets(state, id, name, ctx.rows, exercise);
      });
      if (changed) playSaveChime(sound);
      dirty = false;
      ctx.render();
      notify("Sets saved.");
    } catch (error) {
      document.querySelector("#set-error").textContent = error.message;
    }
  };
  document.querySelector("#discard").onclick = () =>
    modal(
      "Discard these changes?",
      "<p>Your saved sets will stay as they were.</p>",
      () => {
        ctx.store.update((s) => {
          delete s.drafts[ctx.draftKey];
        });
        dirty = false;
        ctx.render();
      },
      "Discard changes",
    );
  const copy = document.querySelector("#copy-previous");
  if (copy)
    copy.onclick = () =>
      modal(
        "Use your previous sets?",
        "<p>This replaces the current draft rows. Nothing is saved as a completed set until you select Save sets.</p>",
        () => {
          ctx.rows = draftRows(
            previousSets(ctx.store.state, name, id).map((s) => ({
              id: uid(),
              setID: null,
              weight: setPounds(s),
              reps: s.reps,
              notes: "",
            })),
            sessionSets(ctx.store.state, id, name),
          );
          persist();
          drawRows();
        },
        "Use previous sets",
      );
}
