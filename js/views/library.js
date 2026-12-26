import {
  exercisePreference,
  saveExercisePreference,
} from "../exercise-settings.js";
import { heading, esc, empty } from "../ui.js";
import { setupNotesEditor, bindSetupNotes } from "./setup-notes.js";
import { EQUIPMENT, equipmentFor, equipmentChoices } from "../personal-exercises.js";
import { charts } from "../charts.js";
export function library(ctx, name, { embedded = false } = {}) {
  if (name) {
    const exercise = ctx.exercises.find((e) => e.name === name);
    if (!exercise) return empty("Exercise not found");
    return (
      heading(
        exercise.type.toUpperCase(),
        name,
        `${exercise.majorMuscle}${exercise.minorMuscle ? " · " + exercise.minorMuscle : ""}`,
        `<a class="secondary" href="#history/exercises">All exercises</a>`,
      ) +
      `<section class="card"><p><strong>Equipment</strong> &middot; ${esc(equipmentFor(exercise))}</p>${exercise.description ? `<p>${esc(exercise.description)}</p>` : ""}</section>` +
      preferenceControls(ctx, name) +
      setupNotesEditor(ctx, name) +
      charts(
        ctx.store.state.sets.filter((s) => s.exerciseName === name),
        ctx.store.state.profile,
      )
    );
  }
  return (
    (embedded
      ? ""
      : heading(
          "KNOW YOUR MOVEMENTS",
          "Exercise library",
          `${ctx.exercises.length} exercises in your library.`,
        )) +
    `<div class="actions exercise-library-actions"><a class="secondary" href="#exercises">Add an exercise</a></div><div class="filters"><label class="search-label">Find an exercise<input type="search" id="exercise-search" placeholder="Search exercises or muscles"></label><label>Workout type<select id="exercise-type"><option value="">All types</option>${[
      ...new Set(ctx.exercises.map((e) => e.type)),
    ]
      .sort()
      .map((t) => `<option>${esc(t)}</option>`)
      .join(
        "",
      )}</select></label><label>Primary muscle<select id="exercise-muscle"><option value="">All muscles</option>${[
      ...new Set(ctx.exercises.flatMap((e) => e.majorMuscle.split(/[,;]/).map((name) => name.trim()))),
    ]
      .filter(Boolean)
      .sort()
      .map((t) => `<option>${esc(t)}</option>`)
      .join(
        "",
      )}</select></label><label>Equipment<select id="exercise-equipment"><option value="">All equipment</option>${EQUIPMENT.map(e => `<option>${esc(e)}</option>`).join("")}</select></label></div><div id="exercise-results" class="library-grid"></div>`
  );
}
export function bindLibrary(ctx, name) {
  if (name) {
    bindSetupNotes(ctx, name);
    bindPreferences(ctx);
    return;
  }
  const render = () => {
    const query = document
        .querySelector("#exercise-search")
        .value.toLowerCase(),
      type = document.querySelector("#exercise-type").value,
      muscle = document.querySelector("#exercise-muscle").value,
      equipment = document.querySelector("#exercise-equipment").value;
    const exercises = ctx.exercises.filter(
      (e) =>
        (!type || e.type === type) &&
        (!muscle || e.majorMuscle.split(/[,;]/).some(name => name.trim() === muscle)) &&
        (!equipment || equipmentChoices(e).includes(equipment)) &&
        [e.name, e.majorMuscle, e.minorMuscle]
          .join(" ")
          .toLowerCase()
          .includes(query),
    );
    document.querySelector("#exercise-results").innerHTML =
      exercises
        .map(
          (e) =>
            `<article class="card exercise-card"><a href="#history/exercises/${encodeURIComponent(e.name)}"><div class="row between"><span class="eyebrow">${esc(e.type)}</span><span class="exercise-set-count">${ctx.store.state.sets.filter((s) => s.exerciseName === e.name).length} sets</span></div><h2>${esc(e.name)}</h2><p>${esc(e.majorMuscle)}${e.minorMuscle ? " &middot; " + esc(e.minorMuscle) : ""}</p></a>${preferenceControls(ctx, e.name)}</article>`,
        )
        .join("") ||
      empty("No matching exercises", "Try a different search or filter.");
    bindPreferences(ctx);
  };
  ["exercise-search", "exercise-type", "exercise-muscle", "exercise-equipment"].forEach((id) =>
    document.getElementById(id).addEventListener("input", render),
  );
  render();
}

function preferenceControls(ctx, name) {
  const value = exercisePreference(ctx.store.state, name);
  return `<div class="actions exercise-preferences" aria-label="Exercise preference">${[
    ["favorite", "&#9733; Favorite"],
    ["dislike", "Avoid"],
  ]
    .map(
      ([choice, label]) =>
        `<button type="button" class="secondary" data-exercise-preference="${choice}" data-exercise="${esc(name)}" aria-pressed="${value === choice}">${label}</button>`,
    )
    .join("")}</div>`;
}
function bindPreferences(ctx) {
  const owner = ctx.cloud?.account?.id || "device";
  document.querySelectorAll("[data-exercise-preference]").forEach((button) => {
    button.onclick = () => {
      if ((ctx.cloud?.account?.id || "device") !== owner) return;
      const name = button.dataset.exercise,
        choice = button.dataset.exercisePreference;
      ctx.store.update((s) =>
        saveExercisePreference(
          s,
          name,
          exercisePreference(s, name) === choice ? "neutral" : choice,
        ),
      );
      document
        .querySelectorAll("[data-exercise-preference]")
        .forEach((b) =>
          b.setAttribute(
            "aria-pressed",
            String(
              exercisePreference(ctx.store.state, b.dataset.exercise) ===
                b.dataset.exercisePreference,
            ),
          ),
        );
    };
  });
}
