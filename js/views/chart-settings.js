import { chartOptions, weightUnit } from "../display-settings.js";
import {
  chartPreferences,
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
  return `<section class="card interactive-chart-settings"><h2>Interactive charts</h2><form id="chart-settings"><label>Weight unit · applies throughout Traction<select name="weightUnit"><option value="lb" ${weightUnit(profile) === "lb" ? "selected" : ""}>Pounds (lb)</option><option value="kg" ${weightUnit(profile) === "kg" ? "selected" : ""}>Kilograms (kg)</option></select></label><div class="chart-setting-options">${[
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
    )}</div><button class="secondary" type="submit">Save chart &amp; unit settings</button></form><p class="fine-print">The example below updates immediately. Save to apply these preferences across the app. Fictional data is never added to your journal.</p>${strengthHistory(exampleChartSets(), { preview: true, profile: { ...profile, chartOptions: options } })}</section>`;
}
export function bindChartSettings(ctx) {
  const form = document.getElementById?.("chart-settings");
  if (!form) return;
  const owner = ctx.cloud?.account?.id || "device";
  const values = () => ({
    weightUnit: form.elements.weightUnit.value,
    chartOptions: Object.fromEntries(
      ["lines", "planes", "dateLines", "datePlanes", "projections", "touchRotate"].map((k) => [
        k,
        form.elements[k].checked,
      ]),
    ),
  });
  form.onchange = () => {
    if ((ctx.cloud?.account?.id || "device") !== owner) return;
    ctx.chartControllers?.forEach((c) => c.setPreferences?.(values()));
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if ((ctx.cloud?.account?.id || "device") !== owner) return;
    ctx.store.update((s) => Object.assign(s.profile, values()));
    ctx.render();
    notify("Chart and weight-unit settings saved.");
  };
}
