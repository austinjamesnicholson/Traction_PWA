import { esc, notify } from "../ui.js";
import { setupNotesFor, saveSetupNotes } from "../exercise-settings.js";
export function setupNotesEditor(ctx, name) {
  const notes = setupNotesFor(ctx.store.state, name);
  return `<details class="card private-setup" ${notes ? "open" : ""}><summary>Your machine setup</summary><form id="setup-notes-form"><label>Settings that suit you<textarea name="setupNotes" maxlength="2000" rows="3" placeholder="Seat height, pin position, bench angle...">${esc(notes)}</textarea></label><button class="secondary" type="submit">Save setup notes</button><p class="fine-print">Private to this journal and synced only with your account. Not included in library requests or AI prompts.</p></form></details>`;
}
export function bindSetupNotes(ctx, name) {
  const form = document.querySelector("#setup-notes-form");
  if (!form) return;
  const owner = ctx.cloud?.account?.id || "device";
  form.onsubmit = (event) => {
    event.preventDefault();
    try {
      if ((ctx.cloud?.account?.id || "device") !== owner)
        throw Error(
          "Your account changed. Reopen the exercise before saving setup notes.",
        );
      ctx.store.update((s) =>
        saveSetupNotes(s, name, String(new FormData(form).get("setupNotes"))),
      );
      notify("Your setup notes were saved.");
    } catch (e) {
      notify(e.message);
    }
  };
}
