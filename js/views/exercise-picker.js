import { esc, modal, notify } from "../ui.js";
import { EQUIPMENT } from "../personal-exercises.js";
import { filterExercises } from "../exercise-catalog.js";
import { icon } from "../icons.js";
import { bindPersonalExerciseForm, offerExerciseReview, personalExerciseFields } from "./personal-exercise-form.js";
export function pickExercise(ctx, { workout, blockID, optionIndex, onPick, savedName = "", excludedNames = [] }) {
  const block = workout.items.find((b) => b.id === blockID);
  const replacing = optionIndex !== undefined;
  const excluded = workout.items.flatMap((b) =>
    b.exercises.filter((name, i) => b.id !== blockID || i !== optionIndex),
  );
  excluded.push(...excludedNames);
  const title = replacing
    ? "Change exercise"
    : blockID
      ? "Add an alternative"
      : "Add an exercise";
  const functions = [...new Set(ctx.exercises.map((e) => e.type))].sort();
  const preferred = functions.includes(workout.exerciseType)
    ? workout.exerciseType
    : "";
  const dialog = modal(
    title,
    `<p>${replacing ? "Choose a replacement for " + esc(block.exercises[optionIndex]) + "." : blockID ? "Add another choice to this block. You’ll choose one when training." : "Find the next movement for " + esc(workout.name) + "."}</p><div id="picker-search-panel"><div class="picker-filters"><label class="picker-search">Search exercises<input id="picker-query" type="search" placeholder="Exercise or muscle name" autocomplete="off"></label><label>Body part<select id="picker-part"><option value="">All body parts</option>${["Chest", "Back", "Shoulders", "Arms", "Legs", "Core"].map((s) => `<option>${s}</option>`).join("")}</select></label><label>Body region<select id="picker-region"><option value="">All regions</option><option>Upper</option><option>Lower</option><option>Core</option></select></label><label>Movement<select id="picker-function"><option value="">All movements</option>${functions.map((s) => `<option ${s === preferred ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label><label>Equipment<select id="picker-equipment"><option value="">All equipment</option>${EQUIPMENT.map(e => `<option>${esc(e)}</option>`).join("")}</select></label></div><div class="row between"><p id="picker-count" class="muted" role="status"></p><button type="button" class="quiet" id="picker-clear">Clear filters</button></div><button type="button" class="secondary" id="picker-create">Add exercise to library</button><div id="picker-results" class="picker-results"></div><p class="fine-print">Exercises already used elsewhere in this workout are hidden.</p></div><fieldset id="picker-create-panel" hidden disabled><legend>New personal exercise</legend>${personalExerciseFields()}<p id="picker-save-message" role="status"></p><div class="actions"><button type="button" class="secondary" id="picker-back">Back to search</button><button type="submit" class="primary" id="picker-save">Save exercise</button></div></fieldset>`,
    null,
  );
  const searchPanel = dialog.querySelector("#picker-search-panel");
  const createPanel = dialog.querySelector("#picker-create-panel");
  const form = dialog.querySelector("form");
  const query = dialog.querySelector("#picker-query");
  const name = createPanel.querySelector('[name="name"]');
  const createButton = dialog.querySelector("#picker-create");
  createButton.onclick = () => {
    searchPanel.hidden = true;
    createPanel.hidden = false;
    createPanel.disabled = false;
    if (!name.value) name.value = query.value.trim().slice(0, 120);
    name.focus();
  };
  dialog.querySelector("#picker-back").onclick = () => {
    createPanel.disabled = true;
    createPanel.hidden = true;
    searchPanel.hidden = false;
    createButton.focus();
  };
  bindPersonalExerciseForm(ctx, form, dialog.querySelector("#picker-save"),
    dialog.querySelector("#picker-save-message"), (exercise) => {
      offerExerciseReview(ctx, exercise, () =>
        pickExercise(ctx, { workout, blockID, optionIndex, onPick, excludedNames, savedName: exercise.name }),
      );
    });
  if (savedName) {
    query.value = savedName;
    dialog.querySelector("#picker-function").value = "";
  }
  const render = () => {
    const matches = filterExercises(
      ctx.exercises,
      {
        query: dialog.querySelector("#picker-query").value,
        part: dialog.querySelector("#picker-part").value,
        region: dialog.querySelector("#picker-region").value,
        function: dialog.querySelector("#picker-function").value,
        equipment: dialog.querySelector("#picker-equipment").value,
      },
      excluded,
    );
    dialog.querySelector("#picker-count").textContent =
      `${matches.length} exercises`;
    dialog.querySelector("#picker-results").innerHTML =
      matches
        .map(
          (e) =>
            `<button class="picker-exercise" type="button" data-pick="${esc(e.name)}"><span><strong>${esc(e.name)}</strong><small>${esc(e.majorMuscle)}${e.minorMuscle ? " · " + esc(e.minorMuscle) : ""}</small></span><span class="row"><span class="badge">${esc(e.type)}</span>${icon("plus")}</span></button>`,
        )
        .join("") ||
      '<div class="empty"><h3>No matching exercises</h3><p>Try another search or clear the filters.</p></div>';
    dialog.querySelectorAll("[data-pick]").forEach(
      (button) =>
        (button.onclick = () => {
          try {
            onPick(button.dataset.pick);
            dialog.close();
          } catch (error) {
            notify(error.message);
          }
        }),
    );
  };
  ["picker-query", "picker-part", "picker-region", "picker-function", "picker-equipment"].forEach(
    (id) => dialog.querySelector("#" + id).addEventListener("input", render),
  );
  dialog.querySelector("#picker-clear").onclick = () => {
    ["picker-query", "picker-part", "picker-region", "picker-function", "picker-equipment"].forEach(
      (id) => {
        dialog.querySelector("#" + id).value = "";
      },
    );
    render();
  };
  render();
  query.focus();
}
