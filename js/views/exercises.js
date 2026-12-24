import { heading, esc, notify, date } from "../ui.js";
import {
  exerciseID,
  validatePersonalExercises,
} from "../personal-exercises.js";
import { bindPersonalExerciseForm, offerExerciseReview, personalExerciseFields } from "./personal-exercise-form.js";
export function exercisesPage(ctx) {
  const personal = (ctx.store.state.customExercises || []).filter(
    (e) => e.source !== "master",
  );
  return (
    heading(
      "YOUR EXERCISES",
      "Make the library yours",
      "Save an exercise to your library, then choose whether to submit it for public review.",
      '<a class="secondary" href="#history/exercises">Back to exercises</a>',
    ) +
    `<section class="card narrow"><form id="personal-exercise-form">${personalExerciseFields()}<div class="actions"><button class="primary" type="submit">Save exercise</button></div><p id="exercise-message" role="status"></p></form></section><section class="card"><div class="section-head"><h2>Your personal exercises</h2><button id="refresh-master" class="secondary">Refresh shared library</button></div><div class="personal-exercise-list">${personal.map((e) => `<div><strong>${esc(e.name)}</strong><p>${esc(e.majorMuscle)} &middot; ${esc(e.equipment)}</p></div>`).join("") || "<p>No personal exercises yet.</p>"}</div><p id="master-message" role="status"></p></section><section class="card"><div class="section-head"><h2>Your library requests</h2><button class="secondary" id="load-requests">Check request status</button></div><div id="exercise-requests">Request status is available while signed in.</div></section>`
  );
}
export function bindExercisesPage(ctx) {
  const form = document.querySelector("#personal-exercise-form");
  bindPersonalExerciseForm(ctx, form, form.querySelector('[type="submit"]'),
    document.querySelector("#exercise-message"), (exercise) => {
      ctx.render();
      offerExerciseReview(ctx, exercise);
    });
  document.querySelector("#load-requests").onclick = async () => {
    const node = document.querySelector("#exercise-requests");
    try {
      node.textContent = "Loading...";
      const rows = await ctx.cloud.exerciseRequests();
      node.innerHTML =
        rows
          .map(
            (r) =>
              `<div class="request-row"><strong>${esc(r.name)}</strong><span>${esc(r.status)} &middot; ${date(r.created_at)}</span><p>${esc(r.admin_notes || "")}</p></div>`,
          )
          .join("") || "<p>No requests yet.</p>";
    } catch (e) {
      node.textContent = e.message;
    }
  };
  document.querySelector("#refresh-master").onclick = async () => {
    const node = document.querySelector("#master-message");
    try {
      node.textContent = "Loading...";
      const rows = await ctx.cloud.masterExercises();
      let count = 0;
      ctx.store.update((s) => {
        s.customExercises ||= [];
        for (const row of rows) {
          if (
            (ctx.builtinExercises || []).some(
              (e) => e.name.toLowerCase() === row.name.toLowerCase(),
            )
          )
            continue;
          const e = {
            id: exerciseID(row.name),
            name: row.name,
            majorMuscle: row.primary_muscles,
            minorMuscle: row.secondary_muscles,
            type: row.movement_type,
            equipment: row.equipment,
            setupNotes: "",
            description: row.notes,
            source: "master",
          };
          validatePersonalExercises([e]);
          const existing = s.customExercises.find((x) => x.id === e.id);
          if (existing?.source === "master") Object.assign(existing, e);
          else if (!existing) {
            s.customExercises.push(e);
            count++;
          }
        }
      });
      ctx.render();
      notify(`Shared library refreshed: ${count} new exercises.`);
    } catch (e) {
      node.textContent = e.message;
    }
  };
}
