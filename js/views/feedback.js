import { modal, esc, notify } from "../ui.js";
import { uid } from "../model.js";
export function feedbackDraftKey(owner) {
  return "traction-feedback-v1:" + (owner || "device");
}
export function openFeedback(ctx) {
  const owner = ctx.cloud?.account?.id || "device",
    key = feedbackDraftKey(owner);
  let draft;
  try {
    draft = JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    draft = null;
  }
  draft ||= { id: uid(), message: "" };
  const dialog = modal(
    "Share feedback",
    `<p>Tell us what worked, what felt confusing, or what went wrong on this screen.</p><label>Your feedback<textarea name="feedback" maxlength="4000" rows="5" required>${esc(draft.message)}</textarea></label><p class="fine-print">Only your text and this screen's name are sent. Your draft stays on this device if sending fails.</p>${ctx.cloud?.account ? "" : '<p><a href="#profile">Sign in</a> to send your feedback.</p>'}`,
    async (data) => {
      if ((ctx.cloud?.account?.id || "device") !== owner)
        throw Error("Your account changed. Reopen feedback.");
      await ctx.cloud.submitFeedback({
        id: draft.id,
        message: String(data.get("feedback")),
        page: ctx.routeKey.split("/")[0] || "dashboard",
      });
      localStorage.removeItem(key);
      notify("Thanks! Your feedback was sent.");
    },
    "Send feedback",
  );
  dialog.querySelector("textarea").oninput = (e) => {
    draft = { id: uid(), message: e.target.value };
    try {
      localStorage.setItem(key, JSON.stringify(draft));
    } catch {
      notify("Feedback draft could not be saved on this device.");
    }
  };
}
