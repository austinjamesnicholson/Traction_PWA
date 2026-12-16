import { GOALS } from "../ai-routines.js";
import { EQUIPMENT } from "../personal-exercises.js";
import { esc } from "../ui.js";
export const routineDefaults = (state) => state.profile?.trainingPreferences || {
  frequency: 3, goals: ["General fitness"], equipment: "Commercial gym",
  availableEquipment: ["Bodyweight", "Dumbbells"], anythingElse: "",
};
export function routinePreferenceFields(p, equipmentID = "home-equipment") {
  return `<label>Preferred sessions per week<select name="frequency">${Array.from({ length: 7 }, (_, i) => `<option value="${i + 1}" ${Number(p.frequency) === i + 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label><fieldset class="preference-options"><legend>What are you working toward?</legend>${GOALS.map((g) => `<label><input type="checkbox" name="goals" value="${esc(g)}" ${p.goals?.includes(g) ? "checked" : ""}> ${esc(g)}</label>`).join("")}</fieldset><label>Where will you train?<select name="equipment">${["Commercial gym", "Home gym", "Bodyweight only"].map((e) => `<option ${p.equipment === e ? "selected" : ""}>${e}</option>`).join("")}</select></label><fieldset class="preference-options" id="${equipmentID}"><legend>Equipment available at home</legend>${EQUIPMENT.map((e) => `<label><input type="checkbox" name="availableEquipment" value="${esc(e)}" ${p.availableEquipment?.includes(e) ? "checked" : ""}> ${esc(e)}</label>`).join("")}</fieldset><label>Planned duration (weeks, optional)<input name="durationWeeks" type="number" min="1" max="104" step="1" value="${esc(p.durationWeeks ?? "")}" placeholder="Let AI suggest a duration"></label><label>Anything else?<textarea name="anythingElse" maxlength="2000" rows="4" placeholder="Preferences, time available, experience, or exercises you enjoy">${esc(p.anythingElse || "")}</textarea></label>`;
}
export function readRoutinePreferences(form) {
  const data = new FormData(form);
  return {
    frequency: Number(data.get("frequency")),
    durationWeeks: data.get("durationWeeks") ? Number(data.get("durationWeeks")) : null,
    goals: data.getAll("goals"), equipment: data.get("equipment"),
    availableEquipment: data.getAll("availableEquipment"),
    anythingElse: String(data.get("anythingElse") || "").trim(),
  };
}
export function bindRoutineEquipment(form, home) {
  const update = () => { home.hidden = form.elements.equipment.value !== "Home gym"; };
  form.elements.equipment.onchange = update;
  update();
}
