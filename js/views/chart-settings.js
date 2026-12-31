import { chartOptions, weightUnit } from "../display-settings.js";
import {
  chartPreferences,
  colorModeToggle,
  strengthHistory,
} from "../charts/strength-history.js";
import { exampleChartSets } from "../chart-example.js";
import { notify } from "../ui.js";
export function chartSettingsMarkup(profile) {
  const options = {
    ...chartOptions(profile),
    ...chartPreferences(),
    ...profile.chartOptions,
  };
  return `<section class="card interactive-chart-settings"><h2>Interactive charts</h2><p class="fine-print">Weight units are managed in <a href="#settings/general">General Settings</a>. Colorblind mode uses circle, square, triangle, diamond, and plus symbols for effort levels 1-5; an outlined circle means unknown or legacy effort. The retained strength chart uses symbols and line patterns to distinguish sessions.</p><form id="chart-settings"><div class="chart-setting-options">${colorModeToggle(options.dateColors)}${[
    ["colorblind", "Colorblind mode - use distinct point symbols"],
    ["lines", "Iso-weight lines"],
    ["planes", "Iso-weight planes"],
    ["dateLines", "Date/session lines"],
    ["datePlanes", "Date/session planes"],
    ["projections", "Vertical projections"],
    ["touchRotate", "Touch rotation"],
  ]
    .map(
      ([key, label]) =>
        `<label><input type="checkbox" name="${key}" ${options[key] ? "checked" : ""}>${label}</label>`,
    )
    .join(
      "",
    )}</div><button class="secondary" type="submit">Save chart settings</button></form><p class="fine-print">The example below updates immediately. Save to apply these preferences across the app. Fictional data is never added to your journal.</p>${strengthHistory(exampleChartSets(), { preview: true, profile: { ...profile, chartOptions: options } })}</section>`;
}
export function bindChartSettings(ctx) {
  const form = document.getElementById?.("chart-settings");
  if (!form) return;
  const owner = ctx.cloud?.account?.id || "device";
  const values = () => ({
    chartOptions: Object.fromEntries(
      ["lines", "planes", "dateLines", "datePlanes", "projections", "touchRotate", "colorblind", "dateColors"].map((k) => [
        k,
        form.elements[k].checked,
      ]),
    ),
  });
  form.onchange = () => {
    if ((ctx.cloud?.account?.id || "device") !== owner) return;
    ctx.chartControllers?.forEach((c) => c.setPreferences?.({ ...ctx.store.state.profile, ...values() }));
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if ((ctx.cloud?.account?.id || "device") !== owner) return;
    ctx.store.update((s) => Object.assign(s.profile, values()));
    ctx.render();
    notify("Chart settings saved.");
  };
}
