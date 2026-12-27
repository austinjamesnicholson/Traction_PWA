import {
  weightUnit,
  inputWeight,
  toPounds,
  setPounds,
} from "../display-settings.js";
import { metadataOf, EFFORT_MODEL } from "../set-metadata.js";
import { savedRecommendation, cachedRecommendation } from "../recommendations.js";
import { setEntry } from "./set-entry.js";
import {
  effortInput,
} from "../training-context.js";
import { esc, empty, notify, modal } from "../ui.js";
import { sessionSets, previousSets, validSet } from "../model.js";
import { draftRows, newDraft, commitExerciseSets, applyGuidanceDefaults, resolveGuidanceRows, exerciseDraftHasChanges } from "../exercise-log.js";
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
function currentGuidance(ctx, id, name) {
  const saved = savedRecommendation(ctx.store.state, id, name);
  const cached = ctx.cloud?.account ? cachedRecommendation(ctx.cloud.account.id, id, name) : null;
  return saved && (!cached || saved.generatedAt >= cached.generatedAt) ? saved : cached;
}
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
  applyGuidanceDefaults(ctx.rows, currentGuidance(ctx, id, name), saved);
  dirty = Boolean(ctx.store.state.drafts[key]) && exerciseDraftHasChanges(ctx.rows, saved);
  return (
    `<div class="exercise-entry-layout"><div class="exercise-entry-heading"><a class="entry-back" href="#session/${encodeURIComponent(id)}"><span aria-hidden="true">&#8249;</span> Back</a><h1>${esc(name)}</h1></div><div class="exercise-entry-reference" role="region" aria-label="Guidance and charts" tabindex="0"><details class="exercise-guidance" ${savedRecommendation(ctx.store.state, id, name) || previous.length ? "open" : ""}><summary>AI session guidance</summary>${recommendationCard(ctx, id, name)}</details>
<div class="exercise-entry-charts">${charts(
  ctx.store.state.sets.filter((s) => s.exerciseName === name),
  ctx.store.state.profile,
)}</div></div>` +
    `<div class="exercise-entry-log" role="region" aria-label="Set entry" tabindex="0"><section class="card logging-card"><div class="section-head"><div><p class="eyebrow">THE WORK HAPPENS HERE</p><h2>Current session</h2></div><span class="badge" id="draft-status">${dirty ? "Draft restored" : "Ready to log"}</span></div><form id="sets-form"><div id="set-rows"></div><p class="form-error" id="set-error" role="alert"></p><div class="set-entry-actions"><button type="button" id="add-set" class="secondary">＋ Add set</button><button type="submit" class="primary">Save sets</button><button type="button" id="discard" class="quiet">Discard changes</button></div></form><p class="fine-print">Faint values are AI defaults. Leave them to accept, or tap and type your own. Save sets records the values. Drafts stay on this device until you save or discard them. Use 0 ${weightUnit(ctx.store.state.profile)} for bodyweight sets.</p></section><details class="entry-context"><summary>Your machine setup</summary>${setupNotesEditor(ctx, name)}</details></div>
</div>`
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
    dirty = exerciseDraftHasChanges(ctx.rows, sessionSets(ctx.store.state, id, name));
    ctx.store.update((s) => {
      if (dirty || ctx.rows.some((r) => !r.setID && r.guidanceDefault))
        s.drafts[ctx.draftKey] = structuredClone(ctx.rows);
      else delete s.drafts[ctx.draftKey];
    });
    document.querySelector("#draft-status").textContent = dirty ? "Draft on device" : "Ready to log";
  };
  function drawRows() {
    rowsNode.innerHTML =
      ctx.rows
        .map((r, i) =>
          setEntry(
            r,
            i,
            rowState(r),
            undefined,
            weightUnit(ctx.store.state.profile),
            { group: Boolean(session.groupID) },
          ),
        )
        .join("") || '<p class="muted">No rows. Add a set to begin.</p>';
    rowsNode.querySelectorAll("input, select").forEach(
      (input) =>
        (input.oninput = () => {
          const container = input.closest("[data-row]"),
            row = ctx.rows.find((r) => r.id === container.dataset.row);
          if (input.name.startsWith("effort-"))
            Object.assign(row, effortInput(input.value));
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
            document.querySelector("#set-error").textContent = "";
          } catch (error) {
            document.querySelector("#set-error").textContent = error.message;
          }
        }),
    );
    rowsNode.querySelectorAll("[data-set-type]").forEach(
      (button) =>
        (button.onclick = () => {
          const row = ctx.rows.find(
            (r) => r.id === button.closest("[data-row]").dataset.row,
          );
          row.setType = button.dataset.setType;
          delete row.guidanceDefault;
          applyGuidanceDefaults(ctx.rows, currentGuidance(ctx, id, name), sessionSets(ctx.store.state, id, name));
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
    rowsNode.querySelectorAll("[data-group-timing]").forEach(button => {
      button.onclick = () => {
        const row = ctx.rows.find(r => r.id === button.closest("[data-row]").dataset.row);
        if (!row || row.setID || button.disabled) return;
        if (button.dataset.groupTiming === "start") {
          row.setStartedAt = new Date().toISOString();
          row.completedAt = null;
        } else if (button.dataset.groupTiming === "finish" && row.setStartedAt) {
          row.completedAt = new Date().toISOString();
        } else if (button.dataset.groupTiming === "clear") {
          row.setStartedAt = null;
          row.completedAt = null;
        }
        persist();
        drawRows();
      };
    });
    rowsNode.querySelectorAll("[data-group-quality]").forEach(button => {
      button.onclick = () => {
        const row = ctx.rows.find(r => r.id === button.closest("[data-row]").dataset.row);
        if (!row) return;
        const flags = new Set(row.qualityFlags || []);
        const flag = button.dataset.groupQuality;
        if (flags.has(flag)) flags.delete(flag);
        else flags.add(flag);
        row.qualityFlags = [...flags];
        persist();
        drawRows();
      };
    });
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
  bindRecommendation(ctx, id, name, (entry) => {
    if (applyGuidanceDefaults(ctx.rows, entry, sessionSets(ctx.store.state, id, name))) {
      persist();
      drawRows();
    }
  });
  document.querySelector("#add-set").onclick = () => {
    ctx.rows.push(newDraft(ctx.rows, sessionSets(ctx.store.state, id, name)));
    applyGuidanceDefaults(ctx.rows, currentGuidance(ctx, id, name), sessionSets(ctx.store.state, id, name));
    persist();
    drawRows();
    if (ctx.rows.at(-1).guidanceDefault)
      rowsNode.querySelector(".set-row:last-child")?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    else rowsNode.querySelector(".set-row:last-child input").focus();
  };
  document.querySelector("#sets-form").onsubmit = (event) => {
    event.preventDefault();
    if (resolveGuidanceRows(ctx.rows).some((r) => !validSet(r.weight, r.reps))) {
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
}
