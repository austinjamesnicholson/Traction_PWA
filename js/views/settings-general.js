import { weightUnit } from "../display-settings.js";
import { esc, modal, notify, download } from "../ui.js";
import { importLegacy } from "../model.js";
import { validateState } from "../store.js";
import { checkForAppUpdate } from "../pwa.js";
export function generalSettings(ctx) {
  return `<div class="settings-stack"><section class="card"><h2>Units</h2><form id="unit-settings"><label>Weight unit<select name="weightUnit"><option value="lb" ${weightUnit(ctx.store.state.profile) === "lb" ? "selected" : ""}>Pounds (lb)</option><option value="kg" ${weightUnit(ctx.store.state.profile) === "kg" ? "selected" : ""}>Kilograms (kg)</option></select><small>Applies to logging, guidance, history, and charts.</small></label><button class="secondary">Save units</button></form></section><section class="card"><h2>Active routine</h2><label>Choose your routine<select id="routine" ${ctx.routines.length ? "" : "disabled"}>${ctx.routines.length ? "" : '<option>No routines yet</option>'}${ctx.routines.map((r) => `<option value="${esc(r.id)}" ${r.id === ctx.store.state.routine ? "selected" : ""}>${esc(r.name)} &mdash; ${esc(r.subtitle)}</option>`).join("")}</select></label><p class="fine-print">Changes the workouts shown first.</p><a href="#routines">Build or manage routines</a></section><details class="card settings-disclosure"><summary>Backup &amp; import</summary><p>Export a backup of your journal or restore a previous export.</p><div class="actions"><button class="secondary" id="export">Export backup</button><label class="secondary file-button">Import JSON<input type="file" id="import" accept=".json,application/json"></label></div><p class="fine-print">Backups replace this device's journal after confirmation. Legacy workout imports merge saved sets. Unsaved drafts stay on this device.</p><a href="#database">Review saved database</a></details><details class="card settings-disclosure"><summary>Install &amp; updates</summary><p>On iPhone, open Traction in Safari, choose Share, then Add to Home Screen. In Chrome or Edge, use Install app.</p><p class="fine-print">Open the app online once before using it offline.</p><button class="secondary" id="check-update">Check for app update</button><p id="update-status" role="status"></p></details><section class="card"><h2>Account &amp; sync</h2><p class="fine-print">Manage sign-in, your profile, and private cloud storage.</p><a class="secondary" href="#profile">Open profile &amp; account</a></section></div>`;
}
export function bindGeneralSettings(ctx) {
  const owner = ctx.cloud?.account?.id || "device";
  const sameOwner = () => (ctx.cloud?.account?.id || "device") === owner;
  const form = document.querySelector("#unit-settings");
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!sameOwner()) return;
    const unit = form.elements.weightUnit.value;
    if (!["lb", "kg"].includes(unit)) return;
    ctx.store.update((s) => { s.profile.weightUnit = unit; });
    notify("Weight unit saved.");
  };
  document.querySelector("#routine").onchange = (event) => {
    if (!sameOwner()) return;
    ctx.store.update((s) => {
      s.routine = event.target.value;
    });
    notify("Active routine updated.");
  };
  document.querySelector("#export").onclick = () =>
    download(
      "traction-backup-" + new Date().toISOString().slice(0, 10) + ".json",
      JSON.stringify(ctx.store.state, null, 2),
    );
  document.querySelector("#import").onchange = async (event) => {
    if (!sameOwner()) return;
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 20 * 1024 * 1024)
        throw new Error("Choose a JSON file smaller than 20 MB.");
      const input = JSON.parse(await file.text());
      if (!sameOwner()) return;
      if (Array.isArray(input.setEntries)) {
        const result = importLegacy(ctx.store.state, input, ctx.exercises);
        modal(
          "Import workout history?",
          `<p>Add ${result.count} sets from ${esc(file.name)}? Existing sets will stay in place.</p>${result.excludedLegacy ? `<p>${result.excludedLegacy} legacy Leg Curls sets are excluded because that exercise was retired.</p>` : ""}`,
          () => {
            if (!sameOwner()) return;
            const latest = importLegacy(ctx.store.state, input, ctx.exercises);
            ctx.store.replace(latest.state);
            ctx.render();
            notify(`${latest.count} sets imported.`);
          },
          "Import history",
        );
      } else {
        validateState(input, ctx.exercises, ctx.templates);
        modal(
          "Restore this backup?",
          `<p>This replaces workouts, profile metrics, and drafts in your current journal with ${input.sets.length} sets from ${esc(file.name)}. Export a backup of your current data first if you want to keep it.</p>`,
          () => {
            if (!sameOwner()) return;
            ctx.store.replace(input);
            ctx.render();
            notify("Backup restored.");
          },
          "Replace with backup",
        );
      }
    } catch (error) {
      notify(
        error instanceof SyntaxError
          ? "This file is not valid JSON. No data was changed."
          : error.message,
      );
    }
    event.target.value = "";
  };
  document.querySelector("#check-update").onclick = async () => {
    const status = document.querySelector("#update-status");
    try {
      if (!navigator.onLine) throw new Error("Reconnect to check for updates.");
      if (!("serviceWorker" in navigator))
        throw new Error("App updates need HTTPS or localhost.");
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration)
        throw new Error(
          "Offline setup is not ready. Reload online and try again.",
        );
      const ready = await checkForAppUpdate(registration, message => { status.textContent = message; });
      if (ready) {
        status.textContent = "Update downloaded. Choose Update and reload.";
        await ctx.activateUpdate(registration);
      } else
        status.textContent = "Your installed app is up to date.";
    } catch (error) {
      status.textContent = error.message;
    }
  };
}
