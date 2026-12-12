import { heading, esc, notify, modal } from "../ui.js";
import { GOALS, routinePayload, generatedRoutine } from "../ai-routines.js";
import { EQUIPMENT } from "../personal-exercises.js";
import { draftKey, replaceRoutineDraft } from "../routine-draft.js";
export function aiRoutinePage(ctx) {
  const p = ctx.store.state.profile.trainingPreferences || {
    frequency: 3,
    goals: ["General fitness"],
    equipment: "Commercial gym",
    availableEquipment: ["Bodyweight", "Dumbbells"],
    anythingElse: "",
  };
  return (
    heading(
      "A PLAN TO START FROM",
      "Create a routine with AI",
      "Tell us what fits your life. You can edit every exercise before saving.",
      '<a class="secondary" href="#routines">All routines</a>',
    ) +
    `<section class="card narrow"><form id="ai-routine-form"><label>Preferred sessions per week<select name="frequency">${Array.from({ length: 7 }, (_, i) => `<option value="${i + 1}" ${Number(p.frequency) === i + 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label><fieldset class="preference-options"><legend>What are you working toward?</legend>${GOALS.map((g) => `<label><input type="checkbox" name="goals" value="${esc(g)}" ${p.goals?.includes(g) ? "checked" : ""}> ${esc(g)}</label>`).join("")}</fieldset><label>Where will you train?<select name="equipment">${["Commercial gym", "Home gym", "Bodyweight only"].map((e) => `<option ${p.equipment === e ? "selected" : ""}>${e}</option>`).join("")}</select></label><fieldset class="preference-options" id="home-equipment"><legend>Equipment available at home</legend>${EQUIPMENT.map((e) => `<label><input type="checkbox" name="availableEquipment" value="${esc(e)}" ${p.availableEquipment?.includes(e) ? "checked" : ""}> ${esc(e)}</label>`).join("")}</fieldset><label>Planned duration (weeks, optional)<input name="durationWeeks" type="number" min="1" max="104" step="1" value="${esc(p.durationWeeks ?? "")}" placeholder="Let AI suggest a duration"></label><label>Anything else?<textarea name="anythingElse" maxlength="2000" rows="4" placeholder="Preferences, time available, experience, or exercises you enjoy">${esc(p.anythingElse || "")}</textarea></label><p class="fine-print">These preferences, training experience and preferred set counts, favorite/avoided exercise choices, a summary of up to 40 recently performed exercises (session/set counts and last performed date), and exercise names/muscles/equipment are sent through Supabase to OpenAI. Your name, birth date, sex, and body measurements are excluded. Both AI features share 20 requests per hour, with at least 15 seconds between requests. Additional preferences are limited to 2,000 characters. No routine is saved automatically.</p><button class="primary" id="generate-routine">Generate routine draft</button><p id="ai-routine-status" role="status"></p></form></section><section id="ai-routine-result"></section>`
  );
}
export function bindAIRoutine(ctx) {
  const form = document.querySelector("#ai-routine-form"),
    home = document.querySelector("#home-equipment");
  const equipment = () => {
    home.hidden = form.elements.equipment.value !== "Home gym";
  };
  equipment();
  form.elements.equipment.onchange = equipment;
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
    const data = new FormData(form),
      p = {
        frequency: Number(data.get("frequency")),
        durationWeeks: data.get("durationWeeks")
          ? Number(data.get("durationWeeks"))
          : null,
        goals: data.getAll("goals"),
        equipment: data.get("equipment"),
        availableEquipment: data.getAll("availableEquipment"),
        anythingElse: String(data.get("anythingElse")).trim(),
      };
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
