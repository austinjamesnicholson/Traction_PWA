import { heading, esc, empty } from "../ui.js";
import { setupNotesEditor, bindSetupNotes } from "./setup-notes.js";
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
      setupNotesEditor(ctx, name) +
      charts(ctx.store.state.sets.filter((s) => s.exerciseName === name))
    );
  }
  return (
    (embedded
      ? ""
      : heading(
          "KNOW YOUR MOVEMENTS",
          "Exercise library",
          `${ctx.exercises.length} exercises from the original Traction library.`,
        )) +
    `<div class="actions exercise-library-actions"><a class="secondary" href="#exercises">Add or request an exercise</a></div><div class="filters"><label class="search-label">Find an exercise<input type="search" id="exercise-search" placeholder="Search exercises or muscles"></label><label>Workout type<select id="exercise-type"><option value="">All types</option>${[
      ...new Set(ctx.exercises.map((e) => e.type)),
    ]
      .sort()
      .map((t) => `<option>${esc(t)}</option>`)
      .join(
        "",
      )}</select></label><label>Primary muscle<select id="exercise-muscle"><option value="">All muscles</option>${[
      ...new Set(ctx.exercises.map((e) => e.majorMuscle)),
    ]
      .filter(Boolean)
      .sort()
      .map((t) => `<option>${esc(t)}</option>`)
      .join(
        "",
      )}</select></label></div><div id="exercise-results" class="library-grid"></div>`
  );
}
export function bindLibrary(ctx, name) {
  if (name) {
    bindSetupNotes(ctx, name);
    return;
  }
  const render = () => {
    const query = document
        .querySelector("#exercise-search")
        .value.toLowerCase(),
      type = document.querySelector("#exercise-type").value,
      muscle = document.querySelector("#exercise-muscle").value;
    const exercises = ctx.exercises.filter(
      (e) =>
        (!type || e.type === type) &&
        (!muscle || e.majorMuscle === muscle) &&
        [e.name, e.majorMuscle, e.minorMuscle]
          .join(" ")
          .toLowerCase()
          .includes(query),
    );
    document.querySelector("#exercise-results").innerHTML =
      exercises
        .map(
          (e) =>
            `<a class="card exercise-card" href="#history/exercises/${encodeURIComponent(e.name)}"><div class="row between"><span class="eyebrow">${esc(e.type)}</span><span class="exercise-set-count">${ctx.store.state.sets.filter((s) => s.exerciseName === e.name).length} sets</span></div><h2>${esc(e.name)}</h2><p>${esc(e.majorMuscle)}${e.minorMuscle ? " &middot; " + esc(e.minorMuscle) : ""}</p></a>`,
        )
        .join("") ||
      empty("No matching exercises", "Try a different search or filter.");
  };
  ["exercise-search", "exercise-type", "exercise-muscle"].forEach((id) =>
    document.getElementById(id).addEventListener("input", render),
  );
  render();
}
