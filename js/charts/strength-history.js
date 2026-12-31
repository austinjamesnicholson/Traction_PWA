import { weightUnit, chartOptions, DEFAULT_CHART_OPTIONS } from "../display-settings.js";
import { routinePeriod } from "../routine-period.js";
import { exampleChartSets } from "../chart-example.js";
import { esc } from "../ui.js";
import { retainedStrengthChart } from "./retained-strength.js";
import {
  EFFORT_COLORS,
  sessionColor,
  UNKNOWN_COLOR,
  VIEWS,
  initialStrengthState,
  strengthData,
  visibleStrengthPoints,
  nearbyPoints,
} from "./strength-data.js";
import { pointDescription, strengthSVG, effortSymbol } from "./strength-svg.js";

export function chartPreferences(storage) {
  try {
    const value = JSON.parse(
      (storage || globalThis.localStorage)?.getItem(
        "traction-chart-preferences-v1",
      ) || "{}",
    );
    return typeof value?.touchRotate === "boolean"
      ? { touchRotate: value.touchRotate }
      : {};
  } catch {
    return {};
  }
}
export function saveChartPreferences(touchRotate, storage) {
  try {
    (storage || globalThis.localStorage)?.setItem(
      "traction-chart-preferences-v1",
      JSON.stringify({ touchRotate: !!touchRotate }),
    );
  } catch {
    /* Preference failure must not block chart use. */
  }
}
const types = {
  working: "Working",
  warmUp: "Warm-up",
  dropSet: "Dropset",
  unknown: "Older / unknown type",
};
const effortLabels = [
  "1 · Very easy",
  "2 · Moderate",
  "3 · Challenging",
  "4 · Near failure",
  "5 · Failure",
];
export function effortLegend(symbols = false) {
  return [...effortLabels, "Not recorded / previous definition"].map((label, i) =>
    `<span><svg viewBox="0 0 24 24" aria-hidden="true">${effortSymbol(i < 5 ? i + 1 : null, EFFORT_COLORS[i] || UNKNOWN_COLOR, 12, 12, 6, symbols)}</svg>${label}</span>`).join("");
}
function dateLegend(points) {
  const sessions = new Map(points.map(p => [p.sessionID, p]));
  return [...sessions.values()].map(p => `<span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" fill="${sessionColor(p.sessionNumber)}"/></svg>${esc(new Date(p.date).toLocaleDateString())} ? S${p.sessionNumber}</span>`).join("");
}
const chartLabels = { lines: "Iso-weight lines", planes: "Iso-weight planes", dateLines: "Date/session lines", datePlanes: "Date/session planes", projections: "Vertical projections", touchRotate: "Touch rotation", colorblind: "Colorblind symbols" };

export function colorModeToggle(dateColors, { local = false } = {}) {
  return `<label class="chart-color-mode"><span class="color-mode-effort">Level of effort</span><input type="checkbox" role="switch" aria-label="Color by workout date" ${local ? 'data-filter="dateColors"' : 'name="dateColors"'} ${dateColors ? "checked" : ""}><span class="color-mode-date">Workout date</span></label>`;
}

export function strengthHistory(sets, { preview = false, profile = {} } = {}) {
  const points = strengthData(sets, weightUnit(profile)),
    state = { ...initialStrengthState(points), ...chartOptions(profile), unit: weightUnit(profile) };
  const exercise = sets[0]?.exerciseName || "";
  return `<section class="card strength-history" data-strength-history ${preview ? 'data-preview="true"' : ""} data-exercise="${esc(exercise)}" aria-label="Strength History">
    <div class="section-head"><h2>${preview ? "Example chart" : "Strength History"}</h2><button type="button" class="quiet chart-settings-gear" data-chart-settings-open aria-label="Chart settings" title="Chart settings"><img src="./icons/settings-gear.svg" alt="" width="20" height="20"></button></div>
    <div class="strength-views" role="group" aria-label="Chart perspective">${Object.entries({...VIEWS,retention:"Retained strength"}).map(([view,label])=>`<button type="button" class="secondary" data-view="${view}" aria-pressed="${view===state.view}">${label}</button>`).join("")}</div>
    <div class="strength-plot" data-strength-plot>${strengthSVG(visibleStrengthPoints(points,state),state).svg}</div>
    <div class="strength-legend" data-effort-legend aria-label="Chart legend">${state.dateColors ? dateLegend(visibleStrengthPoints(points,state)) : effortLegend(state.colorblind)}</div>
    <p class="visually-hidden" data-chart-count aria-live="polite"></p>
    <div class="strength-inspect" data-inspect hidden><div data-overlap hidden></div><div data-point-detail aria-live="polite"></div></div>
    <dialog class="chart-local-settings" data-chart-settings aria-label="Chart settings">
      <form method="dialog"><div class="section-head"><h2>Chart settings</h2><button type="submit" class="quiet" aria-label="Close chart settings">✕</button></div>
        <div class="strength-filters"><fieldset><legend>Display</legend>${colorModeToggle(state.dateColors, { local: true })}${Object.entries(chartLabels).map(([key,label])=>`<label><input type="checkbox" data-filter="${key}" ${state[key]?"checked":""}>${label}</label>`).join("")}</fieldset><fieldset><legend>Include sets</legend>${Object.entries(types).map(([key,label])=>`<label><input type="checkbox" data-filter="${key}" ${state[key]?"checked":""}>${label}</label>`).join("")}</fieldset>
          <fieldset><legend>Chart scope</legend><div class="strength-range" role="group" aria-label="History period">${!preview?'<button type="button" class="secondary" data-range="routine">This routine</button>':""}<button type="button" class="secondary" data-range="all">All time</button><button type="button" class="secondary" data-range="custom">Date range</button></div>
            <div class="strength-range chart-date-range" data-custom-dates hidden><label>From<input type="date" data-filter="from"></label><label>To<input type="date" data-filter="to"></label></div>
            <p class="form-error" data-date-error hidden>Choose an end date on or after the start date.</p>
          </fieldset>
        </div><button type="button" class="secondary" data-reset>Reset 3D view</button><button type="submit" class="primary">Done</button>
      </form>
    </dialog>
  </section>`;
}
export function pointDetails(point) {
  if (!point)
    return '<p class="muted">Select a point to see its details and notes.</p>';
  const fields = [
    [
      point.completionRecorded ? "Completed" : "Logged",
      new Date(point.date).toLocaleString(),
    ],
    ["Session", point.sessionNumber],
    ["Set", point.setNumber],
    [
      "Weight",
      `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(point.weight)} ${point.unit}`,
    ],
    ["Reps", point.reps],
    ["Effort", point.effortDescription],
    ["Type", types[point.setType]],
  ];
  return `<h3 tabindex="-1">Selected set</h3><dl class="strength-detail-grid">${fields.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl><div class="strength-note"><strong>Set note</strong><p>${esc(point.notes) || "No note recorded."}</p></div>`;
}

// All controls are local to this mounted chart, never persisted to the journal.
export function bindStrengthHistory(
  root,
  sets,
  {
    active = () => true,
    requestFrame = globalThis.requestAnimationFrame?.bind(globalThis) ||
      ((fn) => fn()),
    Resize = globalThis.ResizeObserver,
    profile = {},
    period = null,
    preview = false,
    localOptions = {},
    savePreferences = () => {},
  } = {},
) {
  const original = strengthData(sets),
    state = {
      ...initialStrengthState(original),
      ...chartOptions(profile),
      ...chartPreferences(),
      ...profile.chartOptions,
      unit: weightUnit(profile),
      range: !preview && period?.start ? "routine" : "all",
      ...localOptions,
    },
    dataByUnit = new Map([["lb", original]]);
  if (state.range === "routine" && !period?.start) state.range = "all";
  const plot = root.querySelector("[data-strength-plot]"),
    inspect = root.querySelector("[data-inspect]"),
    detail = root.querySelector("[data-point-detail]"),
    overlap = root.querySelector("[data-overlap]");
  let visible = [],
    projected = [],
    width = 720,
    height = 420,
    drag = null,
    queued = false,
    observer,
    disposed = false;
  const alive = () => !disposed && root.isConnected !== false && active();
  function render({ geometryOnly = false } = {}) {
    if (!alive()) return;
    width = Math.max(280, Math.min(1200, Math.round(plot.clientWidth || 720)));
    height = width < 500 ? 350 : 420;
    if (!dataByUnit.has(state.unit))
      dataByUnit.set(state.unit, strengthData(sets, state.unit));
    const all = dataByUnit.get(state.unit);
    visible = visibleStrengthPoints(all, state).filter(
      (p) => state.range !== "routine" || period?.sessionIDs.has(p.sessionID),
    );
    if (!visible.some((p) => p.key === state.selected)) state.selected = null;
    state.sessionNumbers = new Map(all.map(p => [p.sessionID, p.sessionNumber]));
    const retention = state.view === "retention";
    const result = retention ? retainedStrengthChart(visible.map(p => sets[Number(p.key)]),state,width,height) : strengthSVG(visible,state,width,height);
    projected = result.projected || [];
    plot.innerHTML = result.svg;
    plot.classList.toggle(
      "touch-rotating",
      state.touchRotate && state.view === "3d",
    );
    if (geometryOnly) return;
    const legend = root.querySelector("[data-effort-legend]");
    if (legend) legend.innerHTML = retention ? result.legend : state.dateColors ? dateLegend(visible) : effortLegend(state.colorblind);
    root
      .querySelectorAll("[data-view]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.view === state.view)),
      );
    root.querySelectorAll("[data-filter]").forEach(input => { if (input.type === "checkbox") input.checked = !!state[input.dataset.filter]; });
    const in3D = state.view === "3d";
    root
      .querySelectorAll(
        "[data-filter=lines], [data-filter=planes], [data-filter=projections], [data-reset], [data-touch-rotate]",
      )
      .forEach((input) => {
        input.disabled = !in3D;
      });
    const touch = root.querySelector("[data-touch-rotate]");
    touch?.setAttribute("aria-pressed", String(state.touchRotate));
    if (touch)
      touch.textContent = `Touch rotation: ${state.touchRotate ? "on" : "off"}`;
    root.querySelector("[data-chart-count]").textContent =
      `${visible.length} of ${all.length} valid sets shown${all.length < sets.length ? `; ${sets.length - all.length} invalid or undated records omitted` : ""}. ${state.from && state.to && state.from > state.to ? "The start date is after the end date." : ""}`;
    root
      .querySelectorAll("[data-range]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.range === state.range)),
      );
    const routineButton = [...root.querySelectorAll("[data-range]")].find(b=>b.dataset.range==="routine");
    if (routineButton) routineButton.disabled = !period?.start;
    if (inspect) inspect.hidden = retention || !state.selected;
    const customDates = root.querySelector("[data-custom-dates]");
    if (customDates) customDates.hidden = state.range !== "custom";
    const dateError = root.querySelector("[data-date-error]");
    if (dateError) dateError.hidden = !(state.range === "custom" && state.from && state.to && state.from > state.to);
    detail.innerHTML = pointDetails(
      visible.find((p) => p.key === state.selected),
    );
  }
  function schedule() {
    if (queued) return;
    queued = true;
    requestFrame(() => {
      queued = false;
      render({ geometryOnly: true });
    });
  }
  function choose(key, matches = []) {
    if (!alive()) return;
    state.selected = key;
    overlap.hidden = matches.length < 2;
    overlap.innerHTML =
      matches.length > 1
        ? `<label>${matches.length} nearby / overlapping sets<select data-overlap-picker>${matches.map((p) => `<option value="${p.key}" ${p.key === key ? "selected" : ""}>${esc(pointDescription(p))}</option>`).join("")}</select></label>`
        : "";
    const select = overlap.querySelector("select");
    if (select)
      select.onchange = () => {
        state.selected = select.value;
        render();
      };
    render();
  }
  root.querySelectorAll("[data-view]").forEach((button) => {
    button.onclick = () => {
      if (!alive()) return;
      state.view = button.dataset.view;
      state.selected = null;
      drag = null;
      overlap.hidden = true;
      render();
    };
  });
  root.querySelectorAll("[data-filter]").forEach((input) => {
    input.onchange = () => {
      if (!alive()) return;
      state[input.dataset.filter] =
        input.type === "checkbox" ? input.checked : input.value;
      if (Object.hasOwn(DEFAULT_CHART_OPTIONS, input.dataset.filter)) savePreferences(input.dataset.filter, state[input.dataset.filter]);
      overlap.hidden = true;
      render();
    };
  });
  root.querySelector("[data-reset]").onclick = () => {
    state.yaw = -0.55;
    state.pitch = 0.42;
    render();
  };
  const clearDates = root.querySelector("[data-clear-dates]");
  if (clearDates)
    clearDates.onclick = () => {
      state.from = "";
      state.to = "";
      root
        .querySelectorAll("[data-filter=from], [data-filter=to]")
        .forEach((i) => {
          i.value = "";
        });
      overlap.hidden = true;
      render();
    };
  const touchToggle = root.querySelector("[data-touch-rotate]");
  if (touchToggle)
    touchToggle.onclick = () => {
      state.touchRotate = !state.touchRotate;
      saveChartPreferences(state.touchRotate);
      drag = null;
      render();
    };
  root.querySelectorAll("[data-range]").forEach((button) => {
    button.onclick = () => {
      if (!alive()) return;
      state.range = button.dataset.range;
      if (state.range !== "custom") { state.from = ""; state.to = ""; root.querySelectorAll("[data-filter=from], [data-filter=to]").forEach(i=>i.value=""); }
      overlap.hidden = true;
      render();
    };
  });
  const gear = root.querySelector("[data-chart-settings-open]");
  if (gear) gear.onclick = () => root.querySelector("[data-chart-settings]")?.showModal();
  function hit(event) {
    const box = plot.querySelector("svg")?.getBoundingClientRect();
    if (!box?.width || !box.height) return;
    const matches = nearbyPoints(
      projected,
      ((event.clientX - box.left) * width) / box.width,
      ((event.clientY - box.top) * height) / box.height,
      18,
    );
    if (matches.length) choose(matches[0].key, matches);
  }
  plot.onpointerdown = (event) => {
    if (!alive() || event.isPrimary === false || event.button > 0) return;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      rotate:
        state.view === "3d" &&
        (event.pointerType === "mouse" || state.touchRotate),
    };
    if (drag.rotate) {
      plot.setPointerCapture?.(event.pointerId);
      event.preventDefault();
    }
  };
  plot.onpointermove = (event) => {
    if (!drag || drag.id !== event.pointerId || !alive()) return;
    if (
      Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 6
    )
      drag.moved = true;
    if (drag.rotate && drag.moved) {
      state.yaw -= (event.clientX - drag.x) * 0.008;
      state.pitch = Math.max(
        -1.15,
        Math.min(1.15, state.pitch + (event.clientY - drag.y) * 0.008),
      );
      schedule();
      event.preventDefault();
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
  };
  plot.onpointerup = (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const moved = drag.moved;
    drag = null;
    if (plot.hasPointerCapture?.(event.pointerId))
      plot.releasePointerCapture(event.pointerId);
    if (!moved && alive()) hit(event);
  };
  plot.onpointercancel = () => {
    drag = null;
  };
  plot.onlostpointercapture = () => {
    drag = null;
  };
  plot.onkeydown = (event) => {
    if (!alive()) return;
    const point = event.target.closest?.("[data-point]");
    if (point && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      const p = projected.find((p) => p.key === point.dataset.point);
      if (p) {
        choose(p.key, nearbyPoints(projected, p.x, p.y));
        detail.querySelector("h3")?.focus();
      }
      return;
    }
    if (event.key === "Escape") {
      state.touchRotate = false;
      // Escape pauses rotation for this mounted chart only.
      drag = null;
      render();
      return;
    }
    if (
      state.view !== "3d" ||
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    event.preventDefault();
    if (event.key === "ArrowLeft") state.yaw += 0.12;
    if (event.key === "ArrowRight") state.yaw -= 0.12;
    if (event.key === "ArrowUp")
      state.pitch = Math.max(-1.15, state.pitch - 0.1);
    if (event.key === "ArrowDown")
      state.pitch = Math.min(1.15, state.pitch + 0.1);
    render();
    plot.querySelector("svg")?.focus();
  };
  plot.onclick = (event) => {
    if (!alive()) return;
    if (event.detail === 0) {
      const target = event.target.closest?.("[data-point]");
      const p = projected.find((p) => p.key === target?.dataset.point);
      if (p) choose(p.key, nearbyPoints(projected, p.x, p.y));
    } else if (typeof globalThis.PointerEvent === "undefined") hit(event);
  };
  render();
  if (Resize) {
    observer = new Resize(() => {
      if (!alive()) {
        observer.disconnect();
        return;
      }
      schedule();
    });
    observer.observe(plot);
  }
  return {
    state,
    render,
    setPreferences(preferences) {
      if (!alive()) return;
      Object.assign(state, chartOptions(preferences), {
        unit: weightUnit(preferences),
      });
      drag = null;
      render();
    },
    dispose() {
      disposed = true;
      observer?.disconnect();
      plot.onpointerdown =
        plot.onpointermove =
        plot.onpointerup =
        plot.onpointercancel =
        plot.onlostpointercapture =
        plot.onkeydown =
        plot.onclick =
          null;
    },
  };
}
export function bindCharts(ctx) {
  const owner = ctx.cloud?.account?.id || "device";
  if (ctx.chartViewOwner !== owner) {
    ctx.chartViewOwner = owner;
    ctx.chartViewOptions = new Map();
  }
  ctx.chartControllers?.forEach((c) => {
    if (c.owner === owner && c.key && c.state) {
      const keys = ["view","range","from","to","working","warmUp","dropSet","unknown","yaw","pitch"];
      ctx.chartViewOptions.set(c.key,Object.fromEntries(keys.map(key=>[key,c.state[key]])));
    }
    c.dispose();
  });
  ctx.chartControllers = [
    ...document.querySelectorAll("[data-strength-history]"),
  ].map((root) => {
    const key = (root.dataset.preview ? "preview" : ctx.routeKey) + "|" + root.dataset.exercise;
    const controller = bindStrengthHistory(
      root,
      root.dataset.preview
        ? exampleChartSets()
        : ctx.store.state.sets.filter(
            (s) => s.exerciseName === root.dataset.exercise,
          ),
      {
        active: () => (ctx.cloud?.account?.id || "device") === owner,
        profile: ctx.store.state.profile,
        preview: !!root.dataset.preview,
        localOptions: ctx.chartViewOptions.get(key),
        savePreferences: (name, value) => {
          if ((ctx.cloud?.account?.id || "device") !== owner) return;
          const settingsForm = root.dataset.preview && document.getElementById("chart-settings");
          if (settingsForm?.elements[name]) {
            settingsForm.elements[name].checked = value;
            settingsForm.onchange?.();
            return;
          }
          ctx.store.update(s => { s.profile.chartOptions = { ...chartOptions(s.profile), [name]: value }; });
          ctx.chartControllers?.forEach(c => c.setPreferences(ctx.store.state.profile));
        },
        period: routinePeriod(
          ctx.store.state,
          ctx.store.state.customRoutines.find(
            (r) =>
              r.id ===
              (ctx.store.state.sessions.find((s) =>
                ctx.routeKey?.startsWith("hub/" + s.sessionID + "/"),
              )?.routineID || ctx.store.state.routine),
          ) || ctx.store.state.customRoutines[0],
        ),
      },
    );
    return {...controller,key,owner};
  });
}
