import { WEEKDAYS, weekView } from "../schedule.js";
import { notify } from "../ui.js";
export function weekSettingsMarkup(profile, id = "home-week-settings") {
  const p = weekView(profile);
  return `<form id="${id}" class="week-settings"><div class="form-grid"><label>Calendar view<select name="mode"><option value="rolling" ${p.mode === "rolling" ? "selected" : ""}>Dynamic · today in the center</option><option value="fixed" ${p.mode === "fixed" ? "selected" : ""}>Fixed calendar week</option></select></label><label>Week starts on<select name="startDay" ${p.mode === "rolling" ? "disabled" : ""}>${WEEKDAYS.map((day, i) => `<option value="${i}" ${p.startDay === i ? "selected" : ""}>${day}</option>`).join("")}</select></label></div><button class="secondary" type="submit">Save week settings</button></form>`;
}
export function bindWeekSettings(ctx, id = "home-week-settings") {
  const form = document.getElementById?.(id);
  if (!form) return;
  const owner = ctx.cloud?.account?.id || "device";
  form.elements.mode.onchange = () => {
    form.elements.startDay.disabled = form.elements.mode.value === "rolling";
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if ((ctx.cloud?.account?.id || "device") !== owner) return;
    ctx.store.update((s) => {
      s.profile.weekView = {
        mode: form.elements.mode.value,
        startDay: Number(form.elements.startDay.value),
      };
    });
    ctx.render();
    notify("Week settings saved.");
  };
}
