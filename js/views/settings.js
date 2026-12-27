import { resetTutorials } from "../tutorial.js";
import { notify } from "../ui.js";
import { chartSettingsMarkup, bindChartSettings } from "./chart-settings.js";
import { weekSettingsMarkup, bindWeekSettings } from "./week-settings.js";
import { generalSettings, bindGeneralSettings } from "./settings-general.js";
import { aiSettings, bindAISettings } from "./settings-ai.js";
import { heading } from "../ui.js";
export { profile, bindProfile } from "./profile.js";
const sections = [
  ["general", "General Settings", "Units, active routine, backups, app updates, and account."],
  ["ai", "AI Settings", "Exercise guidance, routine-building defaults, and what AI may see."],
  ["home", "Home Page Settings", "Choose how your home calendar shows the week."],
  ["charts", "Chart Settings", "Guides, touch rotation, and symbols for colorblind viewing."],
];
const icons = {
  general: '<path d="M4 7h16M4 17h16M8 4v6M16 14v6"/>',
  ai: '<path d="m12 3 2.6 6.4L21 12l-6.4 2.6L12 21l-2.6-6.4L3 12l6.4-2.6Z"/>',
  home: '<path d="m3 11 9-8 9 8M6 10v11h12V10M10 21v-7h4v7"/>',
  charts: '<path d="M4 3v17h17M8 15l4-6 4 3 5-7"/>',
};
export function settings(ctx, section) {
  const current = sections.find(([id]) => id === section);
  if (!current) return heading("MAKE IT YOURS", "Settings", "Choose what you want to adjust.") +
    `<div class="settings-hub">${sections.map(([id,title,description]) => `<a class="settings-category card" href="#settings/${id}"><span class="settings-category-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">${icons[id]}</svg></span><span><h2>${title}</h2><p>${description}</p></span><span class="settings-chevron" aria-hidden="true">&#8250;</span></a>`).join("")}</div><section class="card"><h2>Walkthroughs</h2><p>Replay the workout tutorials the next time you visit each workout page.</p><button class="secondary" id="reset-tutorials">Replay tutorials</button></section>`;
  const navigation = `<a class="settings-back" href="#settings">&#8249; All settings</a><nav class="settings-subnav" aria-label="Settings sections">${sections.map(([id,title]) => `<a href="#settings/${id}" ${id === section ? 'aria-current="page"' : ""}>${title.replace(" Settings", "")}</a>`).join("")}</nav>`;
  const contents = section === "general" ? generalSettings(ctx)
    : section === "ai" ? aiSettings(ctx)
    : section === "charts" ? chartSettingsMarkup(ctx.store.state.profile)
    : `<section class="card settings-home"><h2>Week calendar</h2><p class="fine-print">Choose a fixed calendar week or keep today in the center of a moving week.</p>${weekSettingsMarkup(ctx.store.state.profile, "settings-week-settings")}</section>`;
  return `<div class="settings-page">${navigation}${heading("MAKE IT YOURS", current[1], current[2])}${contents}</div>`;
}
export function bindSettings(ctx, section) {
  const replay = document.querySelector("#reset-tutorials");
  if (replay) replay.onclick = () => {
    resetTutorials(ctx.cloud.account?.id || "device");
    notify("Walkthroughs are ready to replay.");
  };
  if (section === "general") bindGeneralSettings(ctx);
  else if (section === "ai") bindAISettings(ctx);
  else if (section === "charts") bindChartSettings(ctx);
  else if (section === "home") bindWeekSettings(ctx, "settings-week-settings");
}
