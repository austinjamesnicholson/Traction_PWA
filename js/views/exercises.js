import { heading, esc, notify, date } from "../ui.js";
import {
  EQUIPMENT,
  addPersonalExercise,
  exerciseID,
  validatePersonalExercises,
} from "../personal-exercises.js";
export function exercisesPage(ctx) {
  const personal = (ctx.store.state.customExercises || []).filter(
    (e) => e.source !== "master",
  );
  return (
    heading(
      "YOUR EXERCISES",
      "Make the library yours",
      "Save a personal exercise, or send a partial suggestion for an admin to complete.",
      '<a class="secondary" href="#history/exercises">Back to exercises</a>',
    ) +
    `<section class="card narrow"><form id="personal-exercise-form"><label>Exercise name<input name="name" maxlength="120" required></label><div class="form-grid"><label>Primary target muscles<input name="majorMuscle" maxlength="160" placeholder="e.g. Chest, triceps"></label><label>Secondary muscles<input name="minorMuscle" maxlength="160" placeholder="Optional"></label><label>Movement type<select name="type"><option value="">Not sure yet</option>${["Push", "Pull", "Legs", "Core", "Cardio", "Other"].map((s) => `<option>${s}</option>`).join("")}</select></label><label>Equipment<select name="equipment"><option value="">Not sure yet</option>${EQUIPMENT.map((s) => `<option>${s}</option>`).join("")}</select></label></div><label>Your machine setup (private)<textarea name="setupNotes" maxlength="2000" rows="3"></textarea></label><label>Library request description (shared if approved)<textarea name="description" maxlength="2000" rows="3" placeholder="General exercise description only; omit your personal machine settings."></textarea></label><div class="actions"><button class="primary" name="action" value="personal">Save personal exercise</button><button class="secondary" name="action" value="request">Request library addition</button></div><p class="fine-print">Personal exercises need a name, primary muscles, movement type, and equipment. Library requests can be incomplete and are reviewed before publication.</p><p id="exercise-message" role="status"></p></form></section><section class="card"><div class="section-head"><h2>Your personal exercises</h2><button id="refresh-master" class="secondary">Refresh shared library</button></div><div class="personal-exercise-list">${personal.map((e) => `<div><strong>${esc(e.name)}</strong><p>${esc(e.majorMuscle)} &middot; ${esc(e.equipment)}</p></div>`).join("") || "<p>No personal exercises yet.</p>"}</div><p id="master-message" role="status"></p></section><section class="card"><div class="section-head"><h2>Your library requests</h2><button class="secondary" id="load-requests">Check request status</button></div><div id="exercise-requests">Request status is available while signed in.</div></section>`
  );
}
export function bindExercisesPage(ctx) {
  const form = document.querySelector("#personal-exercise-form");
  form.onsubmit = async (event) => {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(form)),
      message = document.querySelector("#exercise-message");
    const buttons = [...form.querySelectorAll("button")];
    buttons.forEach((b) => (b.disabled = true));
    try {
      if (event.submitter?.value === "request") {
        await ctx.cloud.submitExerciseRequest(input);
        message.textContent =
          "Request sent for admin review. Your personal library is unchanged.";
      } else {
        ctx.store.update((s) =>
          addPersonalExercise(s, ctx.builtinExercises || ctx.exercises, input),
        );
        ctx.render();
        notify("Personal exercise saved. It is ready in the routine builder.");
      }
    } catch (e) {
      message.textContent = e.message;
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
  };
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
          if (existing) Object.assign(existing, e);
          else {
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
