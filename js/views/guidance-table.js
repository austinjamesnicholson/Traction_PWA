import {
  weightUnit,
  weightText,
  inputWeight,
  toPounds,
  fromPounds,
  setPounds,
} from "../display-settings.js";
import { previousSets } from "../model.js";
import { effortLabel } from "../training-context.js";
import { esc, modal } from "../ui.js";
import { setTypeSymbol } from "./set-entry.js";
const empty =
  '<span class="guidance-empty" aria-label="Not available">&mdash;</span>';
export function targetChange(target, baseline, unit = "") {
  if (baseline == null) return '<span class="guidance-change" aria-label="No comparable previous set" title="No comparable previous set">&mdash;</span>';
  const low = Array.isArray(target) ? target[0] : target;
  const high = Array.isArray(target) ? target[1] : target;
  const delta = baseline < low ? low - baseline : baseline > high ? high - baseline : 0;
  const label = delta > 0 ? "Increase" : delta < 0 ? "Decrease" : "No change";
  const detail = delta ? ` by ${Math.round(Math.abs(delta) * 100) / 100}${unit ? " " + unit : ""}` : Array.isArray(target) ? " (previous reps within target range)" : "";
  return `<span class="guidance-change ${delta > 0 ? "increase" : delta < 0 ? "decrease" : "unchanged"}" role="img" aria-label="${label}${detail}" title="${label}${detail}">${delta > 0 ? "&#9650;" : delta < 0 ? "&#9660;" : "="}</span>`;
}
const groupType = (s) => s?.setType === "dropSet" ? "working" : s?.setType;
export function guidanceTable(ctx, sessionID, name, result) {
  const profile = ctx.store.state.profile;
  const unit = weightUnit(profile);
  const previous = previousSets(ctx.store.state, name, sessionID),
    targets = result?.sets || [];
  const rows = Array.from(
    { length: Math.max(previous.length, targets.length, result ? 0 : 1) },
    (_, i) => {
      const p = previous[i],
        a = targets[i];
      const type = groupType(a);
      const ordinal = targets.slice(0, i).filter((s) => groupType(s) === type).length;
      const baseline = type ? previous.filter((s) => groupType(s) === type)[ordinal] : null;
      const request =
        i === 0
          ? `<td colspan="2" rowspan="${Math.max(previous.length, 1)}" class="guidance-request" aria-label="No AI target">${ctx.cloud?.account ? '<button type="button" class="secondary" id="recommend">Get recommendation</button>' : '<a class="secondary" href="#profile">Sign in for guidance</a>'}</td>`
          : "";
      return `<tr><th scope="row">${i + 1}</th><td aria-label="${p ? weightText(p, profile) + " " + unit : "No previous weight"}">${p ? `<strong>${weightText(p, profile)}</strong>` : empty}</td><td>${p ? p.reps : empty}</td><td>${p?.effort != null ? `<abbr title="${esc(effortLabel(p))}" aria-label="${esc(effortLabel(p))}">${p.effort}/${p.effortScale || 10}</abbr>` : empty}</td><td>${p?.notes?.trim() ? `<button type="button" class="guidance-note-button" data-guidance-note="${esc(p.setID)}" aria-label="Read previous session set ${i + 1} note" title="Read set note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 3h14v18H5zM8 8h8M8 12h8M8 16h5" /></svg></button>` : empty}</td>${!result ? request : `<td aria-label="${a ? weightText(a, profile) + " " + unit : "No AI target"}">${a ? `<span class="guidance-target-weight">${setTypeSymbol(a.setType)}<strong>${weightText(a, profile)}</strong>${targetChange(fromPounds(a.weight, unit), baseline ? fromPounds(baseline.weight, unit) : null, unit)}</span>` : empty}</td><td class="guidance-rep-range">${a ? (a.repsMin === a.repsMax ? String(a.repsMin) : a.repsMin + "-" + a.repsMax) + targetChange([a.repsMin, a.repsMax], baseline?.reps, "reps") : empty}</td>`}</tr>`;
    },
  ).join("");
  return `<div class="guidance-table-wrap"><table class="guidance-table"><caption>Recorded sets and AI targets, in set order.</caption><colgroup><col class="gt-set"></colgroup><colgroup><col class="gt-weight"><col class="gt-reps"><col class="gt-effort"><col class="gt-note"></colgroup><colgroup><col class="gt-target"><col class="gt-target-reps"></colgroup><thead><tr><th scope="col" rowspan="2">Set</th><th scope="colgroup" colspan="4">Previous session</th><th scope="colgroup" colspan="2">AI targets</th></tr><tr><th scope="col">Weight <small>(${unit})</small></th><th scope="col">Reps</th><th scope="col">Effort</th><th scope="col">Note</th><th scope="col">Weight <small>(${unit})</small></th><th scope="col">Reps</th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="guidance-table-empty">No previous sets or AI targets yet.</td></tr>'}</tbody></table></div>${!result ? '<p class="fine-print">Get guidance to fill the AI target columns.</p>' : '<p class="fine-print">&#9650; Increase &middot; &#9660; Decrease &middot; = No change (reps within range) &middot; &mdash; No comparable set. Compared with the same warm-up or working-set position in the previous session; unknown set types are not compared.</p>'}`;
}
export function bindGuidanceNotes(
  ctx,
  sessionID,
  name,
  root = document.querySelector("#ai-result"),
  openNote = modal,
) {
  const owner = ctx.cloud?.account?.id || "device";
  root?.querySelectorAll?.("[data-guidance-note]").forEach((button) => {
    button.onclick = () => {
      if ((ctx.cloud?.account?.id || "device") !== owner) return;
      const previous = previousSets(ctx.store.state, name, sessionID),
        index = previous.findIndex(
          (s) => s.setID === button.dataset.guidanceNote,
        );
      if (index < 0 || !previous[index].notes?.trim()) return;
      const dialog = openNote(
        `Previous session - set ${index + 1} note`,
        `<p class="guidance-set-note">${esc(previous[index].notes)}</p>`,
        null,
      );
      const close = dialog?.querySelector?.(".actions [data-close]");
      if (close) close.textContent = "Close";
    };
  });
}
