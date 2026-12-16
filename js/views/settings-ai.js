import { aiSharing, DEFAULT_AI_SHARING } from "../ai-sharing.js";
import { guidancePreferences, countControls, EXPERIENCE, validGuidance } from "../training-context.js";
import { routineDefaults, routinePreferenceFields, readRoutinePreferences, bindRoutineEquipment } from "./routine-preferences.js";
import { validateProfileExtras } from "../profile-model.js";
import { esc, notify } from "../ui.js";
const sharingOptions = [
  ["history", "Saved workout history", "Past exercise results and routine-building history summaries."],
  ["workoutContext", "Current workout", "Saved sets, muscle overlap, skips, and exercise substitutions in this workout."],
  ["notes", "Written training notes", "Set and skip notes, plus the routine builder's Anything else field."],
  ["priorGuidance", "Previous guidance comparisons", "Earlier targets versus logged results. Requires saved workout history."],
  ["exercisePreferences", "Favorite & avoided exercises", "Helps the routine builder choose exercises you prefer."],
  ["identity", "Name", "Your profile's first and last name. Off by default."],
  ["bodyMetrics", "Body details", "Age, sex, height, and body weight from your profile. Off by default."],
  ["machineSetup", "Machine setup notes", "Setup notes for this exercise, or up to 40 catalog exercises when building a routine. Off by default."],
];
export function aiSettings(ctx) {
  const state = ctx.store.state, guidance = guidancePreferences(state), sharing = aiSharing(state);
  return `<div class="settings-stack"><section class="card"><h2>Exercise recommendations</h2><form id="settings-guidance"><label>Training experience<select name="experience">${EXPERIENCE.map((v) => `<option ${guidance.experience === v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>${countControls(guidance)}<p class="fine-print">Exercise-specific preferences override these defaults.</p><button class="secondary">Save recommendation preferences</button></form></section><details class="card settings-disclosure"><summary>Routine-building defaults</summary><form id="settings-routine">${routinePreferenceFields(routineDefaults(state), "settings-home-equipment")}<button class="secondary">Save routine defaults</button><a href="#routines/ai">Create a routine with AI</a></form></details><section class="card"><h2>What AI may see</h2><p class="fine-print">Applies to both AI features. Only enabled optional context is included when you make a request. Your chosen exercise, routine requirements, and recommendation preferences are needed to create the result.</p><form id="ai-sharing"><div class="sharing-options">${sharingOptions.map(([key,label,detail]) => `<label class="sharing-option"><input type="checkbox" name="${key}" ${sharing[key] ? "checked" : ""}><span><strong>${label}</strong><small>${detail}</small></span></label>`).join("")}</div><p class="fine-print">Exact birth dates, account email, passwords, and unsaved drafts are never included automatically. Written notes and custom names may contain personal details you entered; turn notes off or remove those details before requesting guidance.</p><p class="fine-print">Changes apply to future requests. They do not remove context from requests already sent. Turning off context can make recommendations less specific.</p><button class="secondary">Save AI data preferences</button></form></section></div>`;
}
export function bindAISettings(ctx) {
  const owner = ctx.cloud?.account?.id || "device";
  const sameOwner = () => (ctx.cloud?.account?.id || "device") === owner;
  const guidance = document.querySelector("#settings-guidance");
  guidance.onsubmit = (event) => {
    event.preventDefault();
    if (!sameOwner()) return;
    const values = Object.fromEntries(new FormData(guidance));
    const next = { ...values, workingSets: Number(values.workingSets), warmupSets: Number(values.warmupSets) };
    if (!validGuidance(next)) return notify("Choose valid guidance preferences.");
    ctx.store.update((s) => { s.profile.guidancePreferences = next; });
    notify("Recommendation preferences saved.");
  };
  const routine = document.querySelector("#settings-routine");
  bindRoutineEquipment(routine, document.querySelector("#settings-home-equipment"));
  routine.onsubmit = (event) => {
    event.preventDefault();
    if (!sameOwner()) return;
    try {
      const preferences = readRoutinePreferences(routine);
      const preview = { ...ctx.store.state, profile: { ...ctx.store.state.profile, trainingPreferences: preferences } };
      validateProfileExtras(preview);
      if (preferences.equipment === "Home gym" && !preferences.availableEquipment.length)
        throw Error("Choose the equipment available at home.");
      ctx.store.update((s) => { s.profile.trainingPreferences = preferences; });
      notify("Routine defaults saved.");
    } catch (error) { notify(error.message); }
  };
  const sharing = document.querySelector("#ai-sharing");
  sharing.onsubmit = (event) => {
    event.preventDefault();
    if (!sameOwner()) return;
    const values = Object.fromEntries(Object.keys(DEFAULT_AI_SHARING).map((k) => [k, sharing.elements[k].checked]));
    ctx.store.update((s) => { s.profile.aiSharing = values; });
    notify("AI data preferences saved.");
  };
}
