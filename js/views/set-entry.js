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
function groupTiming(row) {
  const recorded = Boolean(row.setStartedAt && row.completedAt);
  const started = Boolean(row.setStartedAt && !row.completedAt);
  const flags = [
    ["pain", "Pain"],
    ["technique", "Technique issue"],
    ["interrupted", "Interrupted"],
  ];
  return `<div class="group-set-timing"><p class="fine-print">Optional set timing · ${recorded ? "Recorded" : started ? "In progress" : "Not recorded"}</p>
    ${!row.setID ? `<div class="actions"><button type="button" class="secondary" data-group-timing="start" ${row.setStartedAt ? "disabled" : ""}>Start timing</button><button type="button" class="secondary" data-group-timing="finish" ${started ? "" : "disabled"}>Finish timing</button>${row.setStartedAt ? '<button type="button" class="quiet" data-group-timing="clear">Reset timing</button>' : ""}</div>` : ""}
    <div class="actions group-set-flags" role="group" aria-label="Set quality flags">${flags.map(([flag, label]) => `<button type="button" class="secondary" data-group-quality="${flag}" aria-pressed="${Boolean(row.qualityFlags?.includes(flag))}">${label}</button>`).join("")}</div></div>`;
}
export function setEntry(
  row,
  index,
  status,
  rest = { restSeconds: null, restSource: "unavailable" },
  unit = "lb",
  { group = false } = {},
) {
  const type = row.setType || "working",
    legacy =
      row.effort != null &&
      row.effort !== "" &&
      ((row.effortScale || 10) !== 5 || row.effortModel !== EFFORT_MODEL);
  const hint = row.guidanceDefault;
  return `<div class="set-row entry-card" data-row="${esc(row.id)}"><div class="entry-top"><div class="set-number"><span>${index + 1}</span><small data-state class="${status === "Saved" ? "saved" : ""}">${status}</small></div><label class="entry-weight">Weight (${unit})<input name="weight" type="number" inputmode="decimal" min="0" max="${inputWeight(5000, unit)}" step="any" ${hint ? "" : "required"} placeholder="${hint ? esc(inputWeight(hint.weight, unit)) : ""}" value="${esc(inputWeight(row.weight, unit))}" aria-label="Set ${index + 1} weight in ${unit === "kg" ? "kilograms" : "pounds"}"></label><label class="entry-reps">Reps<input name="reps" type="number" inputmode="numeric" min="1" max="1000" step="1" ${hint ? "" : "required"} placeholder="${hint ? esc(hint.reps) : ""}" value="${esc(row.reps)}" aria-label="Set ${index + 1} reps">${hint ? `<small class="guidance-rep-hint">Target ${hint.reps}${hint.repsMax !== hint.reps ? "-" + hint.repsMax : ""}</small>` : ""}</label><button type="button" class="quiet remove-set" data-remove="${esc(row.id)}" aria-label="Remove set ${index + 1}"><span aria-hidden="true">&#215;</span></button></div><div class="entry-bottom"><div class="entry-type"><span>Type</span><details class="type-picker"><summary aria-label="Set ${index + 1} type: ${SET_TYPES[type].label}">${setTypeSymbol(type)}</summary><div class="type-options">${Object.entries(
    SET_TYPES,
  )
    .map(
      ([key, t]) =>
        `<button type="button" data-set-type="${key}" aria-pressed="${key === type}">${setTypeSymbol(key)}${t.label}</button>`,
    )
    .join(
      "",
    )}</div></details></div><label class="notes-label">Notes<input name="notes" maxlength="2000" value="${esc(row.notes)}" placeholder="Optional" aria-label="Set ${index + 1} notes"></label></div><fieldset class="effort-track"><legend>Effort</legend><button class="effort-clear" type="button" data-clear-effort aria-label="Clear effort for set ${index + 1}">Clear</button>${legacy ? `<label class="legacy-effort"><input type="radio" name="effort-${esc(row.id)}" value="legacy:${row.effortScale || 10}:${row.effort}" checked>Keep ${row.effort}/${row.effortScale || 10} (legacy)</label>` : ""}<div class="effort-stops">${EFFORT_LABELS.map((label, i) => `<label><input type="radio" name="effort-${esc(row.id)}" value="${i + 1}" ${!legacy && Number(row.effort) === i + 1 ? "checked" : ""} aria-label="Set ${index + 1} effort ${i + 1}: ${label}"><span>${label}</span><small>${EFFORT_HINTS[i]}</small></label>`).join("")}</div></fieldset>${group ? groupTiming(row) : ""}</div>`;
}
