import {
  weightUnit,
  weightText,
  inputWeight,
  readWeight,
} from "../display-settings.js";
import {
  EXPERIENCE,
  guidancePreferences,
  countControls,
} from "../training-context.js";
import { heading, esc, date, time, notify } from "../ui.js";
import { account, bindAccount } from "./account.js";
import { ageOn, saveProfile } from "../profile-model.js";
function trends(rows, profile = {}) {
  const sorted = [...rows].sort(
    (a, b) => new Date(a.timestamp) - new Date(b.timestamp),
  );
  if (!sorted.length)
    return "<p>No measurements yet. Save your height and weight to start a trend.</p>";
  const visible = sorted.slice(-100),
    min = Math.min(...visible.map((r) => r.bmi)) - 1,
    max = Math.max(...visible.map((r) => r.bmi)) + 1;
  const first = Date.parse(visible[0].timestamp),
    span = Math.max(1, Date.parse(visible.at(-1).timestamp) - first);
  const points = visible
    .map(
      (r) =>
        `${20 + ((Date.parse(r.timestamp) - first) / span) * 560},${130 - ((r.bmi - min) / (max - min)) * 110}`,
    )
    .join(" ");
  return `<svg class="bmi-trend" viewBox="0 0 600 155" role="img" aria-label="BMI over time"><path d="M20 20v110h560" stroke="#526580" fill="none"/><polyline points="${points}" fill="none" stroke="#58d5c4" stroke-width="3"/>${visible.map((r) => `<circle cx="${20 + ((Date.parse(r.timestamp) - first) / span) * 560}" cy="${130 - ((r.bmi - min) / (max - min)) * 110}" r="4" fill="#84afff"><title>${esc(date(r.timestamp))}: BMI ${r.bmi}</title></circle>`).join("")}</svg><p class="fine-print">BMI ${visible[0].bmi} &rarr; ${visible.at(-1).bmi}. Measurements retain the height and weight recorded at that time.</p><div class="measurement-list">${sorted
    .reverse()
    .slice(0, 30)
    .map(
      (r) =>
        `<div><span>${esc(date(r.timestamp))} ${esc(time(r.timestamp))}</span><strong>${weightText({ weight: r.weightLb }, profile)} ${weightUnit(profile)}</strong><span>${Math.floor(r.heightInches / 12)} ft ${r.heightInches % 12} in</span><span>BMI ${r.bmi}</span></div>`,
    )
    .join(
      "",
    )}</div>${rows.length > 30 ? '<p class="fine-print">Showing the latest 30 measurements; the full history is included in backups.</p>' : ""}`;
}
export function profile(ctx) {
  const p = ctx.store.state.profile,
    age = p.dateOfBirth ? ageOn(p.dateOfBirth) : p.age;
  return (
    heading(
      "YOUR TRAINING CONTEXT",
      "Your profile",
      "Your details and body measurements stay in your private account.",
    ) +
    `<section class="card narrow"><form id="profile-form"><h2>About you</h2><div class="form-grid"><label>First name<input name="firstName" maxlength="80" autocomplete="given-name" value="${esc(p.firstName || "")}"></label><label>Last name<input name="lastName" maxlength="80" autocomplete="family-name" value="${esc(p.lastName || "")}"></label><label>Date of birth<input type="date" name="dateOfBirth" autocomplete="bday" value="${esc(p.dateOfBirth || "")}"></label><label>Age<input id="calculated-age" value="${esc(age ?? "")}" readonly aria-label="Calculated age"></label><label>Sex<select name="sex"><option value="">Not specified</option>${["Male", "Female"].map((v) => `<option ${p.sex === v ? "selected" : ""}>${v}</option>`).join("")}</select></label></div><h2>Training guidance</h2><label>Training experience<select name="experience">${EXPERIENCE.map((e) => `<option ${guidancePreferences(ctx.store.state).experience === e ? "selected" : ""}>${e}</option>`).join("")}</select></label>${countControls(guidancePreferences(ctx.store.state))}<p class="fine-print">Rule keeps your set counts fixed. Suggestion lets AI adjust counts with an explanation. Each exercise can override these choices.</p><h2>Body metrics</h2><div class="form-grid"><label>Height (feet)<input type="number" name="feet" min="0" max="9" step="1" value="${esc(p.feet)}"></label><label>Height (inches)<input type="number" name="inches" min="0" max="11.9" step="any" value="${esc(p.inches)}"></label><label>Body weight (${weightUnit(p)})<input type="number" name="weight" min="1" max="${inputWeight(1500, weightUnit(p))}" step="any" value="${esc(inputWeight(p.weight, weightUnit(p)))}"></label><label>Measurement time<input type="datetime-local" name="measuredAt"><small>Leave blank for now.</small></label></div><div class="actions"><button class="primary">Save profile</button><button type="button" id="log-measurement" class="secondary">Log measurement</button></div><p class="fine-print">Changed height or weight creates a dated measurement. Log measurement records another check-in even when values are unchanged.</p></form></section><section class="card narrow"><h2>Weight &amp; BMI history</h2>${trends(ctx.store.state.measurements || [], p)}</section><section id="profile-account">${account(ctx, { embedded: true })}</section>`
  );
}
export function bindProfile(ctx) {
  bindAccount(ctx);
  const form = document.querySelector("#profile-form");
  const save = (force) => {
    try {
      const input = Object.fromEntries(new FormData(form));
      input.weight = readWeight(
        input.weight,
        ctx.store.state.profile.weight,
        weightUnit(ctx.store.state.profile),
      );
      ctx.store.update((s) =>
        saveProfile(s, input, { forceMeasurement: force }),
      );
      ctx.render();
      notify("Profile saved.");
    } catch (e) {
      notify(e.message);
    }
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    save(false);
  };
  const log = document.querySelector("#log-measurement");
  if (log) log.onclick = () => save(true);
  if (form.elements?.dateOfBirth)
    form.elements.dateOfBirth.oninput = () => {
      document.querySelector("#calculated-age").value =
        ageOn(form.elements.dateOfBirth.value) ?? "";
    };
}
