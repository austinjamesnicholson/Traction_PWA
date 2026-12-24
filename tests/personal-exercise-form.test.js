import test from "node:test";
import assert from "node:assert/strict";
import { bindPersonalExerciseForm, offerExerciseReview } from "../js/views/personal-exercise-form.js";

test("saving is personal first and only explicit confirmation sends public exercise details", async () => {
  const originalDocument = globalThis.document;
  const OriginalFormData = globalThis.FormData;
  const input = {
    name: " Home row ", majorMuscle: " Lats ", minorMuscle: "Biceps",
    type: "Pull", equipment: "Dumbbells", setupNotes: "Private setup",
  };
  const state = { customExercises: [] };
  const requests = [];
  const ctx = {
    builtinExercises: [],
    store: { update: (change) => change(state) },
    cloud: {
      account: { id: "test" },
      async submitExerciseRequest(request) {
        requests.push(request);
        throw Error("Connection lost. Try again.");
      },
    },
  };
  const dismiss = { focus() {} };
  const button = { disabled: false, matches: () => false };
  const review = { querySelector: () => button };
  const message = { closest: () => review };
  const dialog = {
    open: false,
    querySelector: (selector) => ({
      form: review, "#exercise-review-message": message, ".actions [data-close]": dismiss,
    })[selector],
    querySelectorAll: () => [dismiss],
    showModal() { this.open = true; },
    close() { this.open = false; },
  };
  globalThis.document = { querySelector: () => dialog };
  globalThis.FormData = class {
    constructor(form) { return Object.entries(form.values || {}); }
  };
  try {
    const form = { values: input };
    const submit = { matches: () => false };
    bindPersonalExerciseForm(ctx, form, submit, {}, (exercise) => offerExerciseReview(ctx, exercise));
    form.onsubmit({ preventDefault() {} });
    assert.equal(submit.disabled, true);
    assert.equal(state.customExercises[0].name, "Home row");
    assert.equal(state.customExercises[0].setupNotes, "Private setup");
    assert.equal(dismiss.textContent, "Not now");
    dismiss.onclick();
    assert.deepEqual(requests, []);

    offerExerciseReview(ctx, state.customExercises[0]);
    globalThis.FormData = class {
      get() { return "General description"; }
    };
    await review.onsubmit({ preventDefault() {}, target: review });
    assert.deepEqual(requests, [{
      name: "Home row", majorMuscle: "Lats", minorMuscle: "Biceps",
      type: "Pull", equipment: "Dumbbells", description: "General description",
    }]);
    assert.equal(dialog.open, true);
    assert.match(message.textContent, /Try again/);
    assert.equal(state.customExercises.length, 1);
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
    globalThis.FormData = OriginalFormData;
  }
});
