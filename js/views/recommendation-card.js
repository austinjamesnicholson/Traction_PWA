import { previousSets } from "../model.js";
import { setTypeSymbol } from "./set-entry.js";
import {
  guidancePreferences,
  countControls,
  effortLabel,
} from "../training-context.js";
import { saveExerciseGuidance } from "../exercise-settings.js";
import { esc } from "../ui.js";
import {
  recommend,
  savedRecommendation,
  saveRecommendation,
  recommendationComparisons,
  cachedRecommendation,
  recommendationFingerprint,
  pendingRecommendation,
} from "../recommendations.js";
function guidance(ctx, id, name, entry) {
  const exercise = ctx.exercises.find((e) => e.name === name),
    session = ctx.store.state.sessions.find((s) => s.sessionID === id);
  const result = entry.result;
  const stale =
    entry.fingerprint !==
    recommendationFingerprint(
      ctx.store.state,
      exercise,
      session,
      ctx.exercises,
    );
  return `<p class="guidance-headline">${esc(result.headline)}</p>${comparisonColumns(ctx, id, name, result)}<p class="guidance-why">${esc(shortText(result.summary, 240))}</p>${result.sessionSuggestion ? (result.sessionSuggestion.length <= 160 ? `<p class="guidance-caution">${esc(result.sessionSuggestion)}</p>` : `<details class="guidance-original"><summary>Original guidance notes</summary><p>${esc(result.sessionSuggestion)}</p></details>`) : ""}${comparisonPreview(ctx, name)}${stale ? '<p class="fine-print">Saved targets retained; refresh when you want new guidance.</p>' : ""}`;
}
export function recommendationCard(ctx, id, name) {
  const user = ctx.cloud?.account;
  const saved = savedRecommendation(ctx.store.state, id, name);
  const cached = user ? cachedRecommendation(user.id, id, name) : null;
  const entry =
    saved && (!cached || saved.generatedAt >= cached.generatedAt)
      ? saved
      : cached;
  return `<section class="card ai-card"><p class="eyebrow">A LITTLE DIRECTION</p><h2>AI session guidance</h2><p id="ai-error" class="warning" role="status"></p><div id="ai-result" aria-live="polite">${entry ? guidance(ctx, id, name, entry) : comparisonColumns(ctx, id, name, null)}</div>${user ? `<button class="secondary" id="recommend">${entry ? "Refresh recommendation" : "Get recommendation"}</button>` : '<a class="secondary" href="#profile">Sign in for guidance</a>'}${guidanceOptions(ctx, name)}<details class="guidance-about"><summary>About AI guidance</summary><p class="fine-print">Recommendations are saved privately and compared with subsequently logged sets. When requested, relevant saved workout history and notes are sent through Supabase to OpenAI. Guidance is advisory; it does not change your logged sets. Completed workout sets, effort, experience, set-count preferences, and recent suggestion-versus-actual comparisons are included. Unsaved drafts, identity, machine setup notes, and body metrics are not sent.</p></details></section>`;
}
export function bindRecommendation(ctx, id, name) {
  const preferences = document.querySelector("#guidance-options");
  const preferencesOwner = ctx.cloud?.account?.id || "device";
  if (preferences)
    preferences.querySelectorAll("select").forEach(
      (select) =>
        (select.onchange = () => {
          preferences.elements.useDefaults.checked = false;
        }),
    );
  if (preferences)
    preferences.onsubmit = (event) => {
      event.preventDefault();
      if ((ctx.cloud?.account?.id || "device") !== preferencesOwner) return;
      const d = new FormData(preferences);
      ctx.store.update((s) =>
        saveExerciseGuidance(
          s,
          name,
          d.get("useDefaults")
            ? null
            : {
                workingSets: Number(d.get("workingSets")),
                warmupSets: Number(d.get("warmupSets")),
              },
        ),
      );
      ctx.render();
    };
  const button = document.querySelector("#recommend");
  if (!button) return;
  const run = async (inProgress) => {
    const exercise = ctx.exercises.find((e) => e.name === name),
      session = ctx.store.state.sessions.find((s) => s.sessionID === id),
      owner = ctx.cloud.account?.id;
    const node = document.querySelector("#ai-result");
    const errorNode = document.querySelector("#ai-error");
    if (errorNode) errorNode.textContent = "";
    button.disabled = true;
    button.textContent = "Getting guidance…";
    const stillHere = () =>
      ctx.cloud.account?.id === owner &&
      document.querySelector("#ai-result") === node;
    try {
      const entry = await (inProgress ||
        recommend(
          ctx.store.state,
          exercise,
          session,
          ctx.cloud,
          true,
          ctx.exercises,
        ));
      if (ctx.cloud.account?.id === owner)
        ctx.store.update((s) => saveRecommendation(s, entry));
      if (stillHere()) node.innerHTML = guidance(ctx, id, name, entry);
    } catch (error) {
      if (stillHere() && errorNode) errorNode.textContent = error.message;
    } finally {
      if (stillHere()) {
        button.disabled = false;
        button.textContent = "Refresh recommendation";
      }
    }
  };
  button.onclick = () => {
    if (!button.disabled) void run();
  };
  const inProgress = pendingRecommendation(ctx.cloud.account?.id, id, name);
  if (inProgress) void run(inProgress);
}

function guidanceOptions(ctx, name) {
  const p = guidancePreferences(ctx.store.state, name),
    override = (ctx.store.state.exerciseSettings || []).find(
      (e) => e.exerciseName === name,
    )?.guidancePreferences;
  return `<details><summary>Guidance preferences: ${p.workingSets} working, ${p.warmupSets} warm-up</summary><form id="guidance-options">${countControls(p)}<label><input type="checkbox" name="useDefaults" ${override ? "" : "checked"}>Use profile defaults (uncheck to save the counts above)</label><button class="secondary">Save guidance preferences</button><a href="#profile">Edit experience and defaults</a></form></details>`;
}

function comparisonPreview(ctx, name) {
  const comparisons = recommendationComparisons(ctx.store.state, name).filter(
    (r) => r.actual.length,
  );
  if (!comparisons.length) return "";
  return `<details><summary>Recent guidance vs. actual</summary>${comparisons.map((r) => `<p>${esc(r.generatedAt.slice(0, 10))}</p><ul>${r.actual.map((a) => `<li>${a.weight} lb / ${a.reps} reps${a.effort ? ` / ${esc(effortLabel(a))}` : ""}: ${a.weightDelta === null ? "extra set (no matching target)" : `${a.weightDelta >= 0 ? "+" : ""}${Math.round(a.weightDelta * 100) / 100} lb, ${a.repsDelta >= 0 ? "+" : ""}${a.repsDelta} reps outside target range`}</li>`).join("")}</ul>`).join("")}</details>`;
}

export function savedGuidanceHistory(state, { sessionID, name } = {}) {
  const rows = [...(state.aiRecommendations || [])]
    .filter(
      (r) =>
        (!sessionID || r.sessionID === sessionID) &&
        (!name || r.exerciseName === name),
    )
    .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  if (!rows.length) return "";
  return `<section class="card"><h2>Saved AI guidance</h2>${rows
    .slice(0, 20)
    .map(
      (r) =>
        `<details><summary>${esc(r.exerciseName)} / ${esc(r.generatedAt.slice(0, 16).replace("T", " "))} UTC</summary><p>${esc(r.result.headline)}</p><p>${esc(r.result.summary)}</p><ol>${r.result.sets.map((s) => `<li>${s.setType === "warmUp" ? "Warm-up" : s.setType === "dropSet" ? "Dropset" : "Working"}: ${s.weight} lb / ${s.repsMin}-${s.repsMax} reps</li>`).join("")}</ol><p>${esc(r.result.sessionSuggestion)}</p><p>${state.sets.filter((s) => s.recommendationID === r.id).length} logged sets linked to this recommendation.</p></details>`,
    )
    .join(
      "",
    )}<p class="fine-print">Showing up to 20 saved recommendations. Full history is included in backups. Recommendations retain their original targets when logged sets are edited.</p></section>`;
}

function shortText(text, max) {
  if (text.length <= max) return text;
  return text.slice(0, max - 1).replace(/\s+\S*$/, "") + "?";
}
function comparisonColumns(ctx, id, name, result) {
  const previous = previousSets(ctx.store.state, name, id);
  return `<div class="guidance-columns"><section><h3>Previous session</h3><ol>${
    previous
      .slice(0, 8)
      .map(
        (s, i) =>
          `<li><span>Set ${i + 1}</span><strong>${s.weight} lb <small>? ${s.reps} reps</small></strong></li>`,
      )
      .join("") || '<li class="fine-print">No previous sets</li>'
  }</ol>${previous.length > 8 ? "<small>First eight shown; full session below.</small>" : ""}</section><section><h3>AI targets</h3><ol>${result ? result.sets.map((s, i) => `<li><span>${setTypeSymbol(s.setType)} ${s.setType === "warmUp" ? "Warm-up" : s.setType === "dropSet" ? "Dropset" : "Working"}</span><strong>${s.weight} lb <small>? ${s.repsMin === s.repsMax ? s.repsMin : s.repsMin + "?" + s.repsMax} reps</small></strong></li>`).join("") : '<li class="fine-print">Get guidance to compare targets here.</li>'}</ol></section></div>`;
}
