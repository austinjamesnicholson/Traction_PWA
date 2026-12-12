import { inputWeight } from "../display-settings.js";
import { EFFORT_MODEL } from "../set-metadata.js";
import { esc } from "../ui.js";
import { EFFORT_LABELS, EFFORT_HINTS } from "../training-context.js";
export const SET_TYPES = {
  warmUp: { label: "Warm-up", file: "warmup" },
  working: { label: "Working", file: "working" },
  dropSet: { label: "Dropset", file: "dropset" },
};
export function setTypeSymbol(type) {
  const t = SET_TYPES[type] || SET_TYPES.working;
  return `<img class="set-type-symbol" src="./icons/sets/${t.file}.svg" alt="${t.label}" width="24" height="24">`;
}
export function setEntry(
  row,
  index,
  status,
  rest = { restSeconds: null, restSource: "unavailable" },
  unit = "lb",
) {
  const type = row.setType || "working",
    legacy =
      row.effort != null &&
      row.effort !== "" &&
      ((row.effortScale || 10) !== 5 || row.effortModel !== EFFORT_MODEL);
  return `<div class="set-row entry-card" data-row="${esc(row.id)}"><div class="entry-top"><div class="set-number"><span>${index + 1}</span><small data-state class="${status === "Saved" ? "saved" : ""}">${status}</small></div><label class="entry-weight">Weight (${unit})<input name="weight" type="number" inputmode="decimal" min="0" max="${inputWeight(5000, unit)}" step="any" required value="${esc(inputWeight(row.weight, unit))}" aria-label="Set ${index + 1} weight in ${unit === "kg" ? "kilograms" : "pounds"}"></label><label class="entry-reps">Reps<input name="reps" type="number" inputmode="numeric" min="1" max="1000" step="1" required value="${esc(row.reps)}" aria-label="Set ${index + 1} reps"></label><button type="button" class="quiet remove-set" data-remove="${esc(row.id)}" aria-label="Remove set ${index + 1}"><span aria-hidden="true">&#215;</span></button></div><div class="entry-bottom"><div class="entry-type"><span>Type</span><details class="type-picker"><summary aria-label="Set ${index + 1} type: ${SET_TYPES[type].label}">${setTypeSymbol(type)}</summary><div class="type-options">${Object.entries(
    SET_TYPES,
  )
    .map(
      ([key, t]) =>
        `<button type="button" data-set-type="${key}" aria-pressed="${key === type}">${setTypeSymbol(key)}${t.label}</button>`,
    )
    .join(
      "",
    )}</div></details></div><label class="notes-label">Notes<input name="notes" maxlength="2000" value="${esc(row.notes)}" placeholder="Optional" aria-label="Set ${index + 1} notes"></label></div><fieldset class="effort-track"><legend>Effort</legend><button class="effort-clear" type="button" data-clear-effort aria-label="Clear effort for set ${index + 1}">Clear</button>${legacy ? `<label class="legacy-effort"><input type="radio" name="effort-${esc(row.id)}" value="legacy:${row.effortScale || 10}:${row.effort}" checked>Keep ${row.effort}/${row.effortScale || 10} (legacy)</label>` : ""}<div class="effort-stops">${EFFORT_LABELS.map((label, i) => `<label><input type="radio" name="effort-${esc(row.id)}" value="${i + 1}" ${!legacy && Number(row.effort) === i + 1 ? "checked" : ""} aria-label="Set ${index + 1} effort ${i + 1}: ${label}"><span>${label}</span><small>${EFFORT_HINTS[i]}</small></label>`).join("")}</div></fieldset><details class="set-timing"><summary>Timing &amp; set context</summary><p class="fine-print">Optional: tap Start immediately before lifting and Complete immediately after. Rest uses saved timestamps, including while the app is in the background.</p><div class="actions"><button type="button" class="quiet" data-timing="start" ${row.setStartedAt || row.completedAt ? "disabled" : ""}>${row.setStartedAt ? "Started" : "Start set"}</button><button type="button" class="quiet" data-timing="complete" ${row.completedAt ? "disabled" : ""}>${row.completedAt ? "Completed" : "Complete set"}</button><button type="button" class="quiet" data-timing="clear">Clear timing</button></div><p class="fine-print">${row.completedAt ? `Completion: ${esc(new Date(row.completedAt).toLocaleTimeString())}` : "Completion not recorded"}</p><p class="fine-print">Preceding rest: ${rest.restSeconds == null ? "Unavailable" : `${Math.round(rest.restSeconds)} seconds (${rest.restSource})`}</p><label>Set ended because of<select name="qualityReason"><option value="">Normal set / not recorded</option>${[
    ["pain", "Pain or discomfort"],
    ["technique", "Compromised technique"],
    ["interrupted", "Interruption"],
  ]
    .map(
      ([value, label]) =>
        `<option value="${value}" ${row.qualityFlags?.includes(value) ? "selected" : ""}>${label}</option>`,
    )
    .join("")}</select></label></details></div>`;
}
