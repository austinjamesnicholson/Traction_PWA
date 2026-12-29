import { esc, number } from "../ui.js";
import { muscleId } from "../analytics/muscle-involvement.js";

// Each path describes one side of a schematic figure. Mirror it for the other side.
const outline = "M60 8C48 8 45 18 47 30L49 39 52 45 51 51 34 59Q20 61 17 78L13 108 6 139 3 153Q3 162 11 167L16 165 15 158 18 153 19 142 29 119 34 97 39 116 37 138 33 166 34 188 39 205 37 226 41 252 37 264Q34 270 45 270L52 269 55 259 55 224 56 203 59 179 60 157";
const front = {
  "front delts": "M34 62Q23 62 20 77L32 83 42 67Z",
  "side delts": "M20 71Q16 77 17 87L24 82Z",
  pecs: "M44 66Q50 66 59 71V90Q47 98 33 83Q36 72 44 66Z",
  biceps: "M18 88L31 85Q33 100 23 112L15 109Z",
  forearms: "M14 113L23 115 17 138 10 147 7 142Z",
  abs: "M47 96Q53 97 59 93V134Q53 130 48 119Z",
  obliques: "M35 90L45 97 46 119 57 137Q44 130 39 121Z",
  "hip flexors": "M39 126L56 140 59 149 53 151 37 139Z",
  adductors: "M54 155L59 150 59 179 56 194 51 182Z",
  quads: "M37 144Q44 146 54 155L55 180 50 199Q43 206 38 189L35 169Z",
  calves: "M40 208L47 210 50 230 44 246 40 230Z",
};
const back = {
  traps: "M52 53L59 53V101L43 80 35 62Z",
  "rear delts": "M34 62L42 76 28 86 19 82Q20 66 34 62Z",
  "side delts": "M19 72L23 81 17 87Q16 81 19 72Z",
  rhomboids: "M43 83L58 103 59 114 47 105 39 91Z",
  lats: "M32 86L44 101 58 117 58 136 44 128 39 116Z",
  triceps: "M18 88L30 86Q33 100 24 113L15 110Z",
  forearms: front.forearms,
  "lower back": "M47 118L59 115V137L45 132Z",
  "rotator cuff": "M35 71L43 80 32 86 26 80Z",
  "hip abductors": "M36 136L46 137 43 154 35 163 33 151Z",
  glutes: "M39 134Q50 131 59 140V157Q50 168 36 155Z",
  hamstrings: "M36 159Q47 169 58 159L54 187 48 203 39 194 35 177Z",
  calves: "M41 204Q51 207 53 220L50 239 44 249 39 232Z",
};
const aliases = {
  chest: "pecs",
  shoulders: "side delts",
  abdominals: "abs",
  quadriceps: "quads",
  calf: "calves",
};

function figure(regions, label, scores, maximum, incomplete = new Set(), linear = false, breakdown) {
  const shapes = mirrored => Object.entries(regions).map(([muscle, path]) => {
    const score = scores.get(muscle) || 0;
    const heat = score ? Math.round(linear ? (100 * score) / maximum : 35 + (65 * score) / maximum) : 0;
    const row = breakdown?.get(muscle);
    const name = row?.muscle || muscle.replace(/\b\w/g, c=>c.toUpperCase());
    const primary = row?.primaryCount || 0, secondary = row?.secondaryCount || 0;
    const interaction = breakdown
      ? ` role="button" tabindex="${mirrored ? -1 : 0}" aria-label="${esc(name)}, ${primary} primary sets, ${secondary} secondary sets" data-muscle-label="${esc(name)}" data-primary="${primary}" data-secondary="${secondary}"`
      : "";
    return `<path class="muscle-region${incomplete.has(muscle) ? " muscle-incomplete" : ""}" data-muscle="${muscle}" d="${path}" style="--heat:${heat}%"${interaction}/>`;
  }).join("");
  return `<figure><svg viewBox="0 0 120 278" ${breakdown ? `role="group" aria-label="${label} muscle targets"` : 'aria-hidden="true"'}>
    <path class="muscle-base" d="${outline} L60 8Z"/>
    <g transform="translate(120 0) scale(-1 1)"><path class="muscle-base" d="${outline} L60 8Z"/></g>
    <g>${shapes(false)}</g><g transform="translate(120 0) scale(-1 1)">${shapes(true)}</g>
  </svg><figcaption>${label}</figcaption></figure>`;
}

export function workoutMuscleMap(muscles, unmapped, options = {}) {
  const incomplete = new Set([...(options.incomplete || [])].map(muscleId));
  if (!muscles.size && !incomplete.size)
    return '<p class="muted">No muscle targets are available for the saved sets.</p>';
  const scores = new Map();
  const regions = { ...front, ...back };
  for (const [name, count] of muscles) {
    const muscle = options.metric ? muscleId(name) : Object.hasOwn(aliases, name) ? aliases[name] : name;
    if (Object.hasOwn(regions, muscle))
      scores.set(muscle, (scores.get(muscle) || 0) + count);
  }
  const maximum = Math.max(0, ...scores.values());
  const labels = [...muscles].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return `<div class="workout-muscle-map"${options.breakdown ? ' data-muscle-breakdown role="group" aria-label="Muscle set breakdown"' : options.heatmapOnly ? ` role="img" aria-label="${esc(labels.map(([name,count])=>name+" "+number(count)+" weighted sets").join(", "))}"` : ""}>
    ${figure(front, "Front", scores, maximum || 1, incomplete, !!options.metric, options.breakdown)}
    ${figure(back, "Back", scores, maximum || 1, incomplete, !!options.metric, options.breakdown)}
    ${options.breakdown ? '<div class="muscle-breakdown-tooltip" role="tooltip" hidden><strong data-muscle-tooltip-name></strong><dl><div><dt>Primary target</dt><dd data-muscle-tooltip-primary></dd></div><div><dt>Secondary target</dt><dd data-muscle-tooltip-secondary></dd></div></dl></div>' : ""}
  </div>
  ${options.metric ? `<p class="muscle-key">0 <span aria-hidden="true"></span> ${number(maximum)} ${esc(options.unit || "")} &middot; ${esc(options.metric)}</p>
  ${incomplete.size ? '<p class="fine-print">Dashed outlines indicate incomplete estimates.</p>' : ""}` : `
  <p class="muscle-key"><span aria-hidden="true"></span> Brighter means more sets</p>
  ${options.heatmapOnly ? "" : `<ul class="muscle-totals" aria-label="Muscle targets and weighted sets">${labels.map(([name, count]) =>
    `<li>${esc(name)} <strong>${number(count)}</strong></li>`).join("")}</ul>
  <p class="fine-print">Primary targets count as one set. Secondary targets count as half.${unmapped ? ` ${unmapped} saved ${unmapped === 1 ? "set has" : "sets have"} no muscle targets.` : ""}</p>`}`}`;
}

// The interactive breakdown is scoped to the Home heatmap.
export function bindMuscleBreakdown(root) {
  if (!root) return;
  const tooltip = root.querySelector(".muscle-breakdown-tooltip");
  if (!tooltip) return;
  let selected = null, pinned = false, dismissListeners;
  const region = target => target?.closest?.("[data-muscle-label]");
  function hide() {
    tooltip.hidden = true;
    selected = null;
    pinned = false;
    dismissListeners?.abort();
    dismissListeners = null;
  }
  function show(target, pin = false) {
    selected = target;
    pinned = pin;
    tooltip.querySelector("[data-muscle-tooltip-name]").textContent = target.dataset.muscleLabel;
    tooltip.querySelector("[data-muscle-tooltip-primary]").textContent = target.dataset.primary + (target.dataset.primary === "1" ? " set" : " sets");
    tooltip.querySelector("[data-muscle-tooltip-secondary]").textContent = target.dataset.secondary + (target.dataset.secondary === "1" ? " set" : " sets");
    tooltip.hidden = false;
    const bounds = target.getBoundingClientRect(), box = tooltip.getBoundingClientRect();
    const viewport = document.documentElement;
    const left = Math.max(8, Math.min(viewport.clientWidth - box.width - 8, bounds.left + bounds.width / 2 - box.width / 2));
    const above = bounds.top - box.height - 8;
    const top = above >= 8 ? above : Math.min(viewport.clientHeight - box.height - 8, bounds.bottom + 8);
    tooltip.style.left = left + "px";
    tooltip.style.top = Math.max(8, top) + "px";
    if (!dismissListeners) {
      dismissListeners = new AbortController();
      const signal = dismissListeners.signal;
      document.addEventListener("pointerdown", event => {
        if (!root.isConnected || !root.contains(event.target)) hide();
      }, { signal });
      document.addEventListener("keydown", event => { if (event.key === "Escape") hide(); }, { signal });
      window.addEventListener("resize", hide, { signal });
      window.addEventListener("scroll", hide, { capture: true, signal });
    }
  }
  root.addEventListener("pointerover", event => {
    const target = region(event.target);
    if (target && event.pointerType !== "touch" && !pinned) show(target);
  });
  root.addEventListener("pointerout", event => {
    if (!pinned && region(event.target) && region(event.relatedTarget) !== selected) hide();
  });
  root.addEventListener("focusin", event => {
    const target = region(event.target);
    if (target && !pinned) show(target);
  });
  root.addEventListener("focusout", event => {
    if (!pinned && !region(event.relatedTarget)) hide();
  });
  const activate = target => {
    if (pinned && selected?.dataset.muscle === target.dataset.muscle) hide();
    else show(target, true);
  };
  root.addEventListener("click", event => {
    const target = region(event.target);
    if (target) activate(target);
    else if (pinned) hide();
  });
  root.addEventListener("keydown", event => {
    const target = region(event.target);
    if (target && ["Enter", " "].includes(event.key)) {
      event.preventDefault();
      activate(target);
    }
  });
}
