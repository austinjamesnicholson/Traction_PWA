import { heading, esc, notify, modal } from "../ui.js";
import { routinePayload, generatedRoutine } from "../ai-routines.js";
import { routineDefaults, routinePreferenceFields, readRoutinePreferences, bindRoutineEquipment } from "./routine-preferences.js";
import { draftKey, replaceRoutineDraft } from "../routine-draft.js";
export function aiRoutinePage(ctx) {
  const p = routineDefaults(ctx.store.state);
  return (
    heading(
      "A PLAN TO START FROM",
      "Create a routine with AI",
      "Tell us what fits your life. You can edit every exercise before saving.",
      '<a class="secondary" href="#routines">All routines</a>',
    ) +
    `<section class="card narrow"><form id="ai-routine-form">${routinePreferenceFields(p)}<p class="fine-print">Your routine requirements and permitted context are sent through Supabase to OpenAI. <a href="#settings/ai">AI Settings</a> controls optional history, notes, exercise preferences, profile details, and machine setup notes. Names and body details are off by default; exact birth dates and account credentials are never included automatically. Both AI features share 20 requests per hour, with at least 15 seconds between requests. Additional preferences are limited to 2,000 characters. No routine is saved automatically.</p><button class="primary" id="generate-routine">Generate routine draft</button><p id="ai-routine-status" role="status"></p></form></section><section id="ai-routine-result"></section>`
  );
}
export function bindAIRoutine(ctx) {
  const form = document.querySelector("#ai-routine-form"),
    home = document.querySelector("#home-equipment");
  bindRoutineEquipment(form, home);
  const show = () => {
    const result = ctx.aiRoutineResult;
    if (!result || result.owner !== ctx.cloud?.account?.id) return;
    const r = result.routine;
    document.querySelector("#ai-routine-result").innerHTML =
      `<section class="card"><h2>${esc(r.name)}</h2><p>${r.durationWeeks} weeks · ${esc(r.aiSummary)}</p><ol class="generated-workouts">${r.workouts.map((w) => `<li><h3>${esc(w.name)}</h3><p>${w.items.map((b) => esc(b.exercises[0])).join(" &middot; ")}</p></li>`).join("")}</ol><button class="primary" id="use-ai-draft">Review &amp; edit this draft</button></section>`;
    document.querySelector("#use-ai-draft").onclick = () => {
      const owner = ctx.cloud?.account?.id,
        key = draftKey(owner),
        raw = localStorage.getItem(key);
      const use = () => {
        if (ctx.cloud?.account?.id !== result.owner)
          throw Error(
            "Your account changed. Generate a new draft in this account.",
          );
        const editor = replaceRoutineDraft(
          localStorage,
          owner,
          "new",
          raw,
          {
            phase: 2,
            name: r.name,
            format: "custom",
            count: r.workouts.length,
            routine: structuredClone(r),
            original: null,
            selectedWorkout: r.workouts[0].id,
            activate: true,
          },
          ctx.exercises,
        );
        ctx.routineEditor = editor;
        location.hash = "#routines/new";
      };
      if (raw)
        modal(
          "Replace your unfinished routine draft?",
          "<p>The AI plan will replace only the current unfinished draft. Saved routines are unchanged.</p>",
          use,
          "Use AI draft",
        );
      else use();
    };
  };
  show();
  form.onsubmit = async (event) => {
    event.preventDefault();
    const p = readRoutinePreferences(form);
    const status = document.querySelector("#ai-routine-status"),
      button = document.querySelector("#generate-routine"),
      owner = ctx.cloud?.account?.id;
    if (!owner) {
      status.textContent = "Sign in from Profile to generate a routine.";
      return;
    }
    if (!p.goals.length) {
      status.textContent = "Choose at least one goal.";
      return;
    }
    if (p.equipment === "Home gym" && !p.availableEquipment.length) {
      status.textContent = "Choose the equipment available at home.";
      return;
    }
    button.disabled = true;
    status.textContent = "Creating your draft...";
    try {
      ctx.store.update((s) => {
        s.profile.trainingPreferences = p;
      });
      const response = await ctx.cloud.requestRoutine(
        routinePayload(p, ctx.exercises, ctx.store.state),
      );
      if (ctx.cloud.account?.id !== owner) return;
      ctx.aiRoutineResult = {
        owner,
        routine: generatedRoutine(response, p, ctx.exercises),
      };
      show();
      status.textContent = "Draft ready. Review it before saving.";
    } catch (e) {
      status.textContent = e.message;
      notify(e.message);
    } finally {
      button.disabled = false;
    }
  };
}
