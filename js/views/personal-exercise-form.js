import { esc, modal, notify } from "../ui.js";
import { EQUIPMENT, addPersonalExercise } from "../personal-exercises.js";

export function personalExerciseFields() {
  return `<label>Exercise name<input name="name" maxlength="120" required></label>
    <div class="form-grid">
      <label>Primary target muscles<input name="majorMuscle" maxlength="160" required placeholder="e.g. Chest, triceps"></label>
      <label>Secondary muscles<input name="minorMuscle" maxlength="160" placeholder="Optional"></label>
      <label>Movement type<select name="type" required><option value="">Choose a movement</option>${["Push", "Pull", "Legs", "Core", "Cardio", "Other"].map((type) => `<option>${type}</option>`).join("")}</select></label>
      <label>Equipment<select name="equipment" required><option value="">Choose equipment</option>${EQUIPMENT.map((value) => `<option>${esc(value)}</option>`).join("")}</select></label>
    </div>
    <label>Your machine setup (private)<textarea name="setupNotes" maxlength="2000" rows="3"></textarea></label>`;
}

export function bindPersonalExerciseForm(ctx, form, submit, message, onSaved) {
  const owner = ctx.cloud?.account?.id;
  form.onsubmit = (event) => {
    event.preventDefault();
    if (submit.matches(":disabled")) return;
    let exercise;
    try {
      if (ctx.cloud?.account?.id !== owner)
        throw Error("Your account changed. Reopen the exercise form.");
      const input = Object.fromEntries(new FormData(form));
      ctx.store.update((state) => {
        exercise = addPersonalExercise(state, ctx.builtinExercises || ctx.exercises, input);
      });
    } catch (error) {
      message.textContent = error.message;
      return;
    }
    submit.disabled = true;
    onSaved(exercise);
  };
}

export function offerExerciseReview(ctx, exercise, onClose) {
  const owner = ctx.cloud?.account?.id;
  const route = globalThis.location?.hash;
  const dialog = modal(
    "Submit for public review?",
    `<p><strong>${esc(exercise.name)}</strong> was saved to your personal library. Would you like to submit its exercise details for review for the public library? Your machine setup stays private.</p>
    ${owner ? '<label>Public description (optional)<textarea name="description" maxlength="2000" rows="3" placeholder="Describe how to perform the exercise."></textarea></label><p id="exercise-review-message" role="status"></p>' : '<p class="muted">Sign in to submit exercises for public review.</p>'}`,
    owner ? async (data) => {
      const form = message.closest("form");
      const submit = form.querySelector('[type="submit"]');
      if (submit.disabled) return false;
      submit.disabled = true;
      message.textContent = "";
      try {
        if (ctx.cloud?.account?.id !== owner)
          throw Error("Your account changed. Reopen the exercise form.");
        const { name, majorMuscle, minorMuscle, type, equipment } = exercise;
        await ctx.cloud.submitExerciseRequest({
          name, majorMuscle, minorMuscle, type, equipment,
          description: String(data.get("description") || "").trim(),
        });
        if (message.isConnected && dialog.open) {
          notify("Exercise submitted for public review.");
          dialog.close();
        }
      } catch (error) {
        message.textContent = error.message;
      } finally {
        submit.disabled = false;
      }
      return false;
    } : null,
    "Submit for review",
  );
  const message = dialog.querySelector("#exercise-review-message");
  const dismiss = dialog.querySelector(".actions [data-close]");
  dismiss.textContent = owner ? "Not now" : "Done";
  dismiss.focus();
  if (onClose) dialog.addEventListener("close", () => {
    if (!dialog.open && globalThis.location?.hash === route && ctx.cloud?.account?.id === owner)
      onClose();
  }, { once: true });
}
