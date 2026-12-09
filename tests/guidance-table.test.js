import test from "node:test";
import assert from "node:assert/strict";
import {
  guidanceTable,
  bindGuidanceNotes,
} from "../js/views/guidance-table.js";
const sessions = [{ sessionID: "old" }, { sessionID: "current" }];
function ctx() {
  return {
    cloud: { account: { id: "tester" } },
    store: {
      state: {
        sessions,
        sets: [
          {
            setID: "p1",
            sessionID: "old",
            exerciseName: "Row",
            timestamp: "2026-12-01T10:00:00Z",
            weight: 60,
            reps: 12,
            effort: 3,
            effortScale: 5,
            notes: "Seat 4\n<img src=x onerror=bad()>& comfortable",
          },
          {
            setID: "p2",
            sessionID: "old",
            exerciseName: "Row",
            timestamp: "2026-12-01T10:01:00Z",
            weight: 65,
            reps: 10,
            effort: 8,
            effortScale: 10,
            notes: "",
          },
          {
            setID: "p3",
            sessionID: "old",
            exerciseName: "Row",
            timestamp: "2026-12-01T10:02:00Z",
            weight: 65,
            reps: 8,
            notes: " ",
          },
        ],
      },
    },
  };
}
const result = {
  sets: [
    { setType: "warmUp", weight: 50, repsMin: 8, repsMax: 12 },
    { setType: "working", weight: 65, repsMin: 8, repsMax: 10 },
    { setType: "working", weight: 67, repsMin: 6, repsMax: 8 },
    { setType: "working", weight: 70, repsMin: 6, repsMax: 6 },
  ],
};
test("guidance table has six requested columns, one row per position and intact ASCII ranges", () => {
  const html = guidanceTable(ctx(), "current", "Row", result),
    body = html.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  assert.equal((body.match(/<tr>/g) || []).length, 4);
  assert.ok(html.includes("Previous session"));
  assert.ok(html.includes("AI targets"));
  assert.ok(html.includes("Effort"));
  assert.ok(html.includes("Note"));
  assert.ok(html.includes('class="guidance-rep-range">8-12'));
  assert.ok(!html.includes("?"));
  assert.ok(html.includes("3/5"));
  assert.ok(html.includes("8/10"));
  assert.ok(html.includes('src="./icons/sets/warmup.svg"'));
  assert.equal((html.match(/data-guidance-note=/g) || []).length, 1);
  assert.ok(!html.includes("Seat 4"));
  assert.ok(html.includes("No previous weight"));
});
test("all prior sets remain visible without AI targets, with no arbitrary eight-set truncation", () => {
  const c = ctx();
  const first = c.store.state.sets[0];
  for (let i = 4; i <= 10; i++)
    c.store.state.sets.push({
      ...first,
      setID: "p" + i,
      timestamp: `2026-12-01T10:${String(i).padStart(2, "0")}:00Z`,
      notes: "",
    });
  const html = guidanceTable(c, "current", "Row", null),
    body = html.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  assert.equal((body.match(/<tr>/g) || []).length, 10);
  assert.ok(html.includes("Get guidance"));
  assert.ok(html.includes('aria-label="No AI target"'));
  assert.ok(!html.includes("undefined"));
});
test("note symbol opens only its prior set note, escaped with original line breaks, and checks account ownership", () => {
  const c = ctx(),
    button = { dataset: { guidanceNote: "p1" } },
    close = { textContent: "" };
  let calls = [];
  const root = { querySelectorAll: () => [button] },
    show = (...args) => {
      calls.push(args);
      return { querySelector: () => close };
    };
  bindGuidanceNotes(c, "current", "Row", root, show);
  button.onclick();
  assert.equal(calls.length, 1);
  assert.match(calls[0][0], /set 1 note/);
  assert.ok(calls[0][1].includes("Seat 4\n"));
  assert.ok(calls[0][1].includes("&lt;img"));
  assert.ok(!calls[0][1].includes("<img"));
  assert.equal(calls[0][2], null);
  assert.equal(close.textContent, "Close");
  c.cloud.account = { id: "different" };
  button.onclick();
  assert.equal(calls.length, 1);
  c.cloud.account = { id: "tester" };
  button.dataset.guidanceNote = "other-set";
  button.onclick();
  assert.equal(calls.length, 1);
});
