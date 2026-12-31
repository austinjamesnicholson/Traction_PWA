import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { referenceSets } from "../scripts/analytics-fixture.mjs";
import { freshState } from "../js/store.js";
import { refreshTesterFixture } from "../scripts/tester-fixture.mjs";
import {
  strengthData,
  initialStrengthState,
  visibleStrengthPoints,
  projectStrength,
  nearbyPoints,
  VIEWS,
  UNKNOWN_COLOR,
  sessionColor,
} from "../js/charts/strength-data.js";
import { strengthSVG, pointDescription } from "../js/charts/strength-svg.js";
import {
  strengthHistory,
  pointDetails,
  bindStrengthHistory,
} from "../js/charts/strength-history.js";
import { retainedStrengthChart } from "../js/charts/retained-strength.js";
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);
test("all 18 reference sets preserve raw values, original numbering, defined effort and notes", () => {
  const sets = referenceSets(),
    before = structuredClone(sets),
    points = strengthData(sets);
  assert.equal(points.length, 18);
  assert.deepEqual(sets, before);
  assert.equal(points.at(-1).setNumber, 3);
  assert.equal(points.at(-1).notes, "Failed seventh rep");
  assert.equal(points[0].effort, 3);
  assert.notEqual(points[0].color, UNKNOWN_COLOR);
  assert.equal(
    visibleStrengthPoints(points, initialStrengthState(points)).length,
    18,
  );
});
test("all four views keep coordinates finite at phone and desktop widths, including empty/single/bodyweight data", () => {
  for (const sets of [
    [],
    referenceSets().slice(0, 1),
    referenceSets(),
    [{ ...referenceSets()[0], weight: 0 }],
  ]) {
    const points = strengthData(sets),
      state = initialStrengthState(points);
    for (const view of Object.keys(VIEWS))
      for (const width of [280, 320, 390, 768, 1100]) {
        const result = strengthSVG(points, { ...state, view }, width, 350);
        assert.ok(!/NaN|Infinity|undefined/.test(result.svg));
        for (const p of result.projected) {
          assert.ok(p.x >= 0 && p.x <= width);
          assert.ok(p.y >= 0 && p.y <= 350);
        }
      }
  }
  assert.equal(
    strengthData([{ ...referenceSets()[0], weight: 0 }])[0].weight,
    0,
  );
});
test("date views preserve chronological spacing, rotated 3D geometry resets, and point colors remain stable", () => {
  const raw = referenceSets(),
    points = strengthData([raw[0], raw[3], raw[6]]),
    state = { ...initialStrengthState(points), view: "date-weight" };
  const p = projectStrength(points, state).points;
  near((p[2].x - p[1].x) / (p[1].x - p[0].x), 4 / 3);
  const reset = projectStrength(points, { ...state, view: "3d" }).points;
  const rotated = projectStrength(points, {
    ...state,
    view: "3d",
    yaw: 1,
  }).points;
  assert.notEqual(reset[0].x, rotated[0].x);
  assert.deepEqual(
    reset.map((p) => p.color),
    rotated.map((p) => p.color),
  );
  assert.deepEqual(
    projectStrength(points, { ...state, view: "3d" }).points,
    reset,
  );
});
test("legacy effort stays gray, absent set types remain accessible, invalid rows are omitted without blocking history", () => {
  const raw = referenceSets().slice(0, 4);
  delete raw[0].effortModel;
  delete raw[1].effort;
  delete raw[2].setType;
  raw[3].timestamp = "bad";
  const p = strengthData(raw);
  assert.equal(p.length, 3);
  assert.equal(p[0].color, UNKNOWN_COLOR);
  assert.equal(p[1].color, UNKNOWN_COLOR);
  assert.equal(p[2].setType, "unknown");
  assert.equal(visibleStrengthPoints(p, initialStrengthState(p)).length, 2);
  const old = strengthData([{ ...raw[2] }]);
  assert.equal(visibleStrengthPoints(old, initialStrengthState(old)).length, 1);
  const imported = strengthData([
    { ...raw[0], weight: "185", reps: "8" },
    { ...raw[0], weight: "", reps: "8" },
  ]);
  assert.equal(imported.length, 1);
  assert.equal(imported[0].weight, 185);
  assert.equal(imported[0].reps, 8);
});
test("filters combine set type and local date boundaries; conversion only changes displayed units", () => {
  const raw = referenceSets();
  raw[0].setType = "warmUp";
  raw[1].setType = "dropSet";
  const p = strengthData(raw),
    state = initialStrengthState(p);
  assert.equal(visibleStrengthPoints(p, state).length, 16);
  state.warmUp = true;
  state.dropSet = true;
  assert.equal(visibleStrengthPoints(p, state).length, 18);
  state.from = p.at(-1).day;
  state.to = p.at(-1).day;
  assert.equal(visibleStrengthPoints(p, state).length, 3);
  state.from = "2027-01-01";
  assert.equal(visibleStrengthPoints(p, state).length, 0);
  near(strengthData(raw, "kg")[0].weight, raw[0].weight / 2.2046226218487757);
  assert.equal(raw[0].weight, 185);
});
test("guides toggle independently, disappear in 2D, and overlapping coordinates retain distinct inspectable sets", () => {
  const raw = referenceSets().slice(0, 2);
  raw[1].weight = raw[0].weight;
  raw[1].reps = raw[0].reps;
  const p = strengthData(raw),
    state = initialStrengthState(p);
  const defaultSVG = strengthSVG(p, state).svg;
  assert.match(defaultSVG, /class="strength-iso"/);
  assert.doesNotMatch(
    defaultSVG,
    /class="strength-plane"|class="strength-projection"/,
  );
  for (const flag of ["lines", "planes", "projections"]) {
    const options = {
      ...state,
      lines: false,
      planes: false,
      projections: false,
      [flag]: true,
    };
    assert.match(
      strengthSVG(p, options).svg,
      new RegExp(
        'class="strength-' +
          { lines: "iso", planes: "plane", projections: "projection" }[flag] +
          '"',
      ),
    );
  }
  const result = strengthSVG(p, {
    ...state,
    view: "weight-reps",
    planes: true,
    projections: true,
  });
  assert.doesNotMatch(
    result.svg,
    /class="strength-iso"|class="strength-plane"|class="strength-projection"/,
  );
  const matches = nearbyPoints(
    result.projected,
    result.projected[0].x,
    result.projected[0].y,
  );
  assert.equal(matches.length, 2);
  assert.notEqual(matches[0].key, matches[1].key);
});
test("same-time sets in different sessions have distinct labels and notes are escaped", () => {
  const raw = [
    referenceSets()[0],
    {
      ...referenceSets()[0],
      setID: "second",
      sessionID: "second",
      notes: "<img src=x onerror=alert(1)>\nKeep line two",
    },
  ];
  const p = strengthData(raw);
  assert.notEqual(pointDescription(p[0]), pointDescription(p[1]));
  const html = pointDetails(p[1]);
  assert.ok(html.includes("&lt;img"));
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("\nKeep line two"));
  const markup = strengthHistory(raw);
  assert.doesNotMatch(markup, /Inspect any visible set|Drag to rotate|data-view="date-reps"/);
  assert.match(markup, /data-chart-settings-open/);
  assert.match(markup, /data-view="retention"/);
  assert.match(markup, /data-strength-history/);
  assert.match(markup, /This routine/);
});
function fixture(width = 390) {
  const node = (dataset = {}) => ({
    dataset,
    innerHTML: "",
    textContent: "",
    value: "",
    checked: false,
    disabled: false,
    hidden: false,
    type: "",
    attributes: {},
    isConnected: true,
    clientWidth: width,
    setAttribute(k, v) {
      this.attributes[k] = v;
    },
    classList: { toggle() {} },
    focus() {
      this.focused = true;
    },
    querySelector() {
      return null;
    },
  });
  const plot = node(),
    svg = {
      getBoundingClientRect: () => ({ left: 0, top: 0, width, height: 350 }),
      focus() {},
    };
  plot.querySelector = () => svg;
  const picker = node(),
    detail = node(),
    overlap = node(),
    overlapSelect = node();
  overlap.querySelector = () =>
    overlap.innerHTML.includes("<select") ? overlapSelect : null;
  const single = new Map([
    ["data-strength-plot", plot],
    ["data-set-picker", picker],
    ["data-point-detail", detail],
    ["data-overlap", overlap],
  ]);
  for (const key of [
    "data-reset",
    "data-clear-dates",
    "data-touch-rotate",
    "data-interaction-hint",
    "data-chart-count",
  ])
    single.set(key, node());
  const views = [...Object.keys(VIEWS),"retention"].map((view) => node({ view })),
    filters = [
      "lines",
      "planes",
      "projections",
      "working",
      "warmUp",
      "dropSet",
      "unknown",
      "from",
      "to",
      "unit",
    ].map((filter) => {
      const n = node({ filter });
      n.type = ["from", "to", "unit"].includes(filter) ? "text" : "checkbox";
      return n;
    });
  const ranges = ["routine", "all", "custom"].map((range) => node({ range }));
  const root = {
    isConnected: true,
    querySelector: (selector) => single.get(selector.slice(1, -1)),
    querySelectorAll: (selector) =>
      selector.split(",").flatMap((s) => {
        s = s.trim();
        if (s === "[data-view]") return views;
        if (s === "[data-range]") return ranges;
        if (s === "[data-filter]") return filters;
        const m = s.match(/^\[data-filter=(.+)\]$/);
        if (m) return filters.filter((f) => f.dataset.filter === m[1]);
        return single.has(s.slice(1, -1)) ? [single.get(s.slice(1, -1))] : [];
      }),
  };
  return {
    root,
    plot,
    picker,
    detail,
    overlap,
    overlapSelect,
    views,
    filters,
    ranges,
    single,
  };
}
test("routine preset limits session membership and global settings update chart geometry and units", () => {
  const f = fixture(),
    sets = referenceSets();
  const sessionID = sets[0].sessionID;
  const c = bindStrengthHistory(f.root, sets, {
    Resize: null,
    period: { start: sets[0].timestamp, sessionIDs: new Set([sessionID]) },
  });
  const count = sets.filter(
    (s) => s.sessionID === sessionID && s.setType === "working",
  ).length;
  assert.match(
    f.single.get("data-chart-count").textContent,
    new RegExp(`^${count} of`),
  );
  f.ranges.find((b) => b.dataset.range === "all").onclick();
  assert.match(f.single.get("data-chart-count").textContent, /^18 of/);
  c.setPreferences({
    weightUnit: "kg",
    chartOptions: {
      lines: false,
      planes: true,
      projections: true,
      touchRotate: false,
    },
  });
  assert.equal(c.state.unit, "kg");
  assert.equal(c.state.planes, true);
  assert.equal(c.state.touchRotate, false);
  assert.match(f.plot.innerHTML, /Weight \(kg\)/);
  assert.match(f.plot.innerHTML, /strength-plane/);
  f.ranges.find((b) => b.dataset.range === "routine").onclick();
  assert.match(
    f.single.get("data-chart-count").textContent,
    new RegExp(`^${count} of`),
  );
  c.dispose();
});
test("bound controls switch views, retain guide state, filter sets, inspect notes and convert units", () => {
  const f = fixture(),
    c = bindStrengthHistory(f.root, referenceSets(), { Resize: null });
  assert.match(f.single.get("data-chart-count").textContent, /18 of 18/);
  f.views.find((v) => v.dataset.view === "weight-reps").onclick();
  assert.equal(c.state.view, "weight-reps");
  assert.equal(f.filters[0].disabled, true);
  f.plot.onclick({detail:0,target:{closest:()=>({dataset:{point:"0"}})}});
  assert.match(f.detail.innerHTML, /Felt strong/);
  const unit = f.filters.find((i) => i.dataset.filter === "unit");
  unit.value = "kg";
  unit.onchange();
  assert.match(f.detail.innerHTML, /kg/);
  const working = f.filters.find((i) => i.dataset.filter === "working");
  working.checked = false;
  working.onchange();
  assert.equal(c.state.selected, null);
  assert.match(f.plot.innerHTML, /No sets match/);
  working.checked = true;
  working.onchange();
  f.views[0].onclick();
  assert.equal(c.state.lines, true);
  assert.equal(f.filters[0].disabled, false);
  f.views.find(v=>v.dataset.view==="retention").onclick();
  assert.match(f.plot.innerHTML,/Relative retained strength/);
  f.ranges.find(b=>b.dataset.range==="custom").onclick();
  const from=f.filters.find(i=>i.dataset.filter==="from");
  from.value="2030-01-01";
  from.onchange();
  assert.match(f.plot.innerHTML,/No comparable working sets/);
  c.dispose();
  assert.equal(f.plot.onpointerdown, null);
});
test("mouse rotation, reset, opt-in touch rotation, cancellation and stale-account responses are safe", () => {
  const f = fixture();
  let active = true;
  const frames = [];
  const c = bindStrengthHistory(f.root, referenceSets(), {
    Resize: null,
    active: () => active,
    requestFrame: (fn) => frames.push(fn),
  });
  const event = (extra = {}) => ({
    pointerId: 1,
    isPrimary: true,
    button: 0,
    pointerType: "mouse",
    clientX: 100,
    clientY: 100,
    preventDefault() {
      this.prevented = true;
    },
    ...extra,
  });
  const initial = c.state.yaw;
  f.plot.onpointerdown(event());
  f.plot.onpointermove(event({ clientX: 140 }));
  assert.ok(c.state.yaw < initial);
  assert.equal(frames.length, 1);
  frames.shift()();
  f.plot.onpointercancel();
  f.single.get("data-reset").onclick();
  assert.equal(c.state.yaw, initial);
  f.single.get("data-touch-rotate").onclick(); // Explicitly disable the new default.
  f.plot.onpointerdown(event({ pointerType: "touch" }));
  f.plot.onpointermove(event({ pointerType: "touch", clientX: 140 }));
  assert.equal(c.state.yaw, initial);
  f.plot.onpointercancel();
  f.single.get("data-touch-rotate").onclick();
  assert.equal(c.state.touchRotate, true);
  f.plot.onpointerdown(event({ pointerType: "touch" }));
  f.plot.onpointermove(event({ pointerType: "touch", clientX: 140 }));
  assert.notEqual(c.state.yaw, initial);
  active = false;
  const old = f.plot.innerHTML;
  frames.shift()();
  assert.equal(f.plot.innerHTML, old);
  c.dispose();
  c.render();
  assert.equal(f.plot.innerHTML, old);
});
test("keyboard and assistive selection support overlapping sets; frame batching and disposal prevent stale redraws", () => {
  const raw = referenceSets().slice(0, 2);
  raw[1].weight = raw[0].weight;
  raw[1].reps = raw[0].reps;
  const f = fixture(),
    frames = [],
    c = bindStrengthHistory(f.root, raw, {
      Resize: null,
      requestFrame: (fn) => frames.push(fn),
    });
  f.views[1].onclick();
  f.plot.onclick({
    detail: 0,
    target: { closest: () => ({ dataset: { point: "0" } }) },
  });
  assert.equal(c.state.selected, "0");
  assert.equal(f.overlap.hidden, false);
  f.overlapSelect.value = "1";
  f.overlapSelect.onchange();
  assert.equal(c.state.selected, "1");
  assert.match(f.detail.innerHTML, /Slower last rep/);
  f.views[0].onclick();
  f.plot.onkeydown({ key: "ArrowRight", target: {}, preventDefault() {} });
  assert.notEqual(c.state.yaw, -0.55);
  f.plot.onkeydown({ key: "Escape", target: {}, preventDefault() {} });
  assert.equal(c.state.touchRotate, false);
});
test("complete tester fixture exercises all four views, units and types without needing new persisted fields", () => {
  const exercises = JSON.parse(
      readFileSync(new URL("../data/exercises.json", import.meta.url)),
    ),
    templates = JSON.parse(
      readFileSync(new URL("../data/templates.json", import.meta.url)),
    );
  const s = refreshTesterFixture(freshState(), exercises, templates),
    raw = s.sets.filter((r) => r.exerciseName === "Barbell Bench Press"),
    points = strengthData(raw);
  assert.ok(points.some((p) => p.setType === "warmUp"));
  assert.ok(points.some((p) => p.setType === "dropSet"));
  assert.ok(points.some((p) => p.notes));
  for (const view of Object.keys(VIEWS))
    assert.equal(
      strengthSVG(points, { ...initialStrengthState(points), view }).projected
        .length,
      23,
    );
});
test("large history remains deterministic without dropping valid sets", () => {
  const seed = referenceSets()[0],
    raw = Array.from({ length: 5000 }, (_, i) => ({
      ...seed,
      setID: `large-${i}`,
      sessionID: `session-${Math.floor(i / 3)}`,
      timestamp: new Date(Date.parse(seed.timestamp) + i * 60000).toISOString(),
    }));
  const p = strengthData(raw);
  assert.equal(p.length, 5000);
  const projected = projectStrength(p, {
    ...initialStrengthState(p),
    view: "date-reps",
  });
  assert.equal(projected.points.length, 5000);
  assert.ok(
    projected.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
  );
});

test("date colors match retained strength across views and after filtering", () => {
  const sets = referenceSets(), points = strengthData(sets);
  const sessionNumbers = new Map(points.map(p => [p.sessionID, p.sessionNumber]));
  const state = { ...initialStrengthState(points), dateColors: true, sessionNumbers };
  const sessionID = points.at(-1).sessionID;
  const selected = points.filter(p => p.sessionID === sessionID);
  const color = sessionColor(sessionNumbers.get(sessionID));
  for (const view of Object.keys(VIEWS))
    assert.ok(strengthSVG(selected, { ...state, view }).svg.includes('fill="' + color + '"'));
  const retention = retainedStrengthChart(sets.filter(s => s.sessionID === sessionID), state);
  assert.ok(retention.svg.includes('stroke="' + color + '"'));
});
