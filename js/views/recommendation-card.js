import {
  weightUnit,
  weightText,
  inputWeight,
  toPounds,
  fromPounds,
  setPounds,
} from "../display-settings.js";
import { guidanceTable, bindGuidanceNotes } from "./guidance-table.js";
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
  return `<p class="guidance-headline">${esc(result.headline)}</p>${guidanceTable(ctx, id, name, result)}${guidanceSummary(result.summary)}${result.sessionSuggestion ? (result.sessionSuggestion.length <= 160 ? `<p class="guidance-caution">${esc(result.sessionSuggestion)}</p>` : `<details class="guidance-original"><summary>Original guidance notes</summary><p>${esc(result.sessionSuggestion)}</p></details>`) : ""}${comparisonPreview(ctx, name)}${stale ? '<p class="fine-print">Saved targets retained; refresh when you want new guidance.</p>' : ""}`;
}
export function guidanceSummary(summary, max = 600) {
  const text = shortText(summary, max).trim();
  const headings = /(?:^|\s)(?:[-*]\s+)?(?:\*\*)?(Most recent session|Earlier history|Current workout|Today['\u2019]s workout|Progression)(?:\*\*)?\s*:\s*(?:\*\*)?/gi;
  const matches = [...text.matchAll(headings)];
  if (matches.length < 2) return `<p class="guidance-why">${esc(text)}</p>`;
  const sections = matches.map((match, index) => ({
    label: match[1].replace(/^today['\u2019]s workout$/i, "Current workout"),
    content: text.slice(match.index + match[0].length, matches[index + 1]?.index ?? text.length).trim(),
  }));
  const intro = text.slice(0, matches[0].index).trim();
  return `${intro ? `<p class="guidance-why">${esc(intro)}</p>` : ""}<dl class="guidance-evidence">${sections.map(({label, content}) => `<div><dt>${esc(label)}</dt><dd>${esc(content)}</dd></div>`).join("")}</dl>`;
}

export function recommendationCard(ctx, id, name) {
  const user = ctx.cloud?.account;
  const saved = savedRecommendation(ctx.store.state, id, name);
  const cached = user ? cachedRecommendation(user.id, id, name) : null;
  const entry =
    saved && (!cached || saved.generatedAt >= cached.generatedAt)
      ? saved
      : cached;
  return `<section class="card ai-card"><p class="eyebrow">A LITTLE DIRECTION</p><h2>AI session guidance</h2><p id="ai-error" class="warning" role="status"></p><div id="ai-result" aria-live="polite">${entry ? guidance(ctx, id, name, entry) : guidanceTable(ctx, id, name, null)}</div>${entry ? (user ? `<button class="secondary" id="recommend">Refresh recommendation</button>` : '<a class="secondary" href="#profile">Sign in for guidance</a>') : ""}${guidanceOptions(ctx, name)}<details class="guidance-about"><summary>About AI guidance</summary><p class="fine-print">Recommendations are saved privately and compared with subsequently logged sets. When requested, relevant saved workout history and notes are sent through Supabase to OpenAI. Guidance is advisory; it does not change your logged sets. Experience and set-count preferences are included; saved workout context and comparisons follow your AI data preferences. Optional history, notes, profile details, and machine setup context follow your <a href="#settings/ai">AI data preferences</a>. Names, body details, and setup notes are off by default. Unsaved drafts and account credentials are never sent automatically.</p><p class="fine-print">&#9650; Increase &middot; &#9660; Decrease &middot; = No change (previous reps within target range) &middot; &mdash; No comparable set. Compared with the same warm-up or working-set position in the previous session; unknown set types are not compared.</p></details></section>`;
}
export function bindRecommendation(ctx, id, name, onRecommendation) {
  bindGuidanceNotes(ctx, id, name);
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
                preferenceMode: d.get("preferenceMode"),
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
    const wasRefresh = button.textContent === "Refresh recommendation";
    let generated = false;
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
      if (stillHere()) {
        generated = true;
        node.after?.(button);
        node.innerHTML = guidance(ctx, id, name, entry);
        bindGuidanceNotes(ctx, id, name, node);
        onRecommendation?.(entry);
      }
    } catch (error) {
      if (stillHere() && errorNode) errorNode.textContent = error.message;
    } finally {
      if (stillHere()) {
        button.disabled = false;
        button.textContent =
          generated || wasRefresh
            ? "Refresh recommendation"
            : "Get recommendation";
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
  return `<details><summary>Guidance preferences: ${p.workingSets} working, ${p.warmupSets} warm-up (${p.preferenceMode || "rule"})</summary><form id="guidance-options">${countControls(p)}<label><input type="checkbox" name="useDefaults" ${override ? "" : "checked"}>Use profile defaults (uncheck to save the choices above)</label><button class="secondary">Save guidance preferences</button><a href="#settings/ai">Edit AI defaults &amp; data preferences</a></form></details>`;
}

function comparisonPreview(ctx, name) {
  const comparisons = recommendationComparisons(ctx.store.state, name).filter(
    (r) => r.actual.length,
  );
  if (!comparisons.length) return "";
  const profile = ctx.store.state.profile,
    unit = weightUnit(profile);
  return `<details><summary>Recent guidance vs. actual</summary>${comparisons.map((r) => `<p>${esc(r.generatedAt.slice(0, 10))}</p><ul>${r.actual.map((a) => `<li>${weightText(a, profile)} ${unit} / ${a.reps} reps${a.effort ? ` / ${esc(effortLabel(a))}` : ""}: ${a.weightDelta === null ? "extra set (no matching target)" : `${a.weightDelta >= 0 ? "+" : ""}${Math.round(fromPounds(a.weightDelta, unit) * 100) / 100} ${unit}, ${a.repsDelta >= 0 ? "+" : ""}${a.repsDelta} reps outside target range`}</li>`).join("")}</ul>`).join("")}</details>`;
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
        `<details><summary>${esc(r.exerciseName)} / ${esc(r.generatedAt.slice(0, 16).replace("T", " "))} UTC</summary><p>${esc(r.result.headline)}</p>${guidanceSummary(r.result.summary, Infinity)}<ol>${r.result.sets.map((s) => `<li>${s.setType === "warmUp" ? "Warm-up" : s.setType === "dropSet" ? "Dropset" : "Working"}: ${weightText(s, state.profile)} ${weightUnit(state.profile)} / ${s.repsMin}-${s.repsMax} reps</li>`).join("")}</ol><p>${esc(r.result.sessionSuggestion)}</p><p>${state.sets.filter((s) => s.recommendationID === r.id).length} logged sets linked to this recommendation.</p></details>`,
    )
    .join(
      "",
    )}<p class="fine-print">Showing up to 20 saved recommendations. Full history is included in backups. Recommendations retain their original targets when logged sets are edited.</p></section>`;
}

function shortText(text, max) {
  if (text.length <= max) return text;
  return text.slice(0, max - 1).replace(/\s+\S*$/, "") + "...";
}
