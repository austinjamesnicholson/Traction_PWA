import test from "node:test";
import assert from "node:assert/strict";
import { freshState, validateState } from "../js/store.js";
import {
  ageOn,
  bodyMetrics,
  saveProfile,
  greeting,
} from "../js/profile-model.js";
import {
  addPersonalExercise,
  allExercises,
  equipmentFor,
} from "../js/personal-exercises.js";
import { createRoutine, addExercise, saveRoutine } from "../js/routines.js";
import { mergeDocuments } from "../js/sync.js";
import { routinePayload, generatedRoutine } from "../js/ai-routines.js";
import { replaceRoutineDraft, draftKey } from "../js/routine-draft.js";
const exercise = {
  name: "Home press",
  majorMuscle: "Chest, triceps",
  minorMuscle: "Shoulders",
  equipment: "Dumbbells",
  type: "Push",
  setupNotes: "Bench flat.",
};
test("DOB computes and stores age around birthdays and leap dates without inventing birthdates", () => {
  assert.equal(ageOn("1990-11-30", new Date("2026-11-29T12:00:00")), 35);
  assert.equal(ageOn("1990-11-30", new Date("2026-11-30T12:00:00")), 36);
  assert.equal(ageOn("2000-02-30"), null);
  assert.equal(ageOn("2099-01-01"), null);
  const s = freshState();
  saveProfile(
    s,
    {
      firstName: "Alex",
      lastName: "Tester",
      dateOfBirth: "1990-11-30",
      gender: "Nonbinary",
    },
    { today: new Date("2026-11-29T12:00:00") },
  );
  assert.equal(s.profile.age, 35);
  assert.equal(s.measurements.length, 0);
});
test("measurements keep timestamped height, weight and BMI; older check-ins do not replace current metrics", () => {
  const s = freshState();
  saveProfile(
    s,
    { feet: "5", inches: "10", weight: "180" },
    { today: new Date("2026-11-29T12:00:00Z") },
  );
  assert.equal(s.measurements[0].bmi, 25.83);
  saveProfile(
    s,
    {
      feet: "5",
      inches: "10",
      weight: "190",
      measuredAt: "2026-11-01T12:00:00Z",
    },
    { forceMeasurement: true, today: new Date("2026-11-29T12:00:00Z") },
  );
  assert.equal(s.measurements.length, 2);
  assert.equal(s.profile.weight, "180");
  assert.equal(s.measurements[1].weightLb, 190);
  saveProfile(
    s,
    { firstName: "Alex" },
    { today: new Date("2026-11-29T12:00:00Z") },
  );
  assert.equal(s.measurements.length, 2);
  validateState(s, [], []);
  assert.equal(bodyMetrics("", 0, 180), null);
  assert.throws(() => saveProfile(s, { weight: "0" }), /positive weight/);
});
test("personal exercises survive routines, journal validation, backups and concurrent measurement merges", () => {
  const base = freshState(),
    local = structuredClone(base),
    remote = structuredClone(base);
  const e = addPersonalExercise(local, [], exercise);
  assert.equal(allExercises(local, [])[0].name, e.name);
  const r = createRoutine("custom", 1);
  r.scheduleEnabled = false;
  addExercise(r.workouts[0], e.name);
  saveRoutine(local, r, allExercises(local, []));
  saveProfile(
    local,
    { feet: "5", inches: "10", weight: "180" },
    { today: new Date("2026-11-01T12:00:00Z") },
  );
  saveProfile(
    remote,
    { feet: "5", inches: "10", weight: "175" },
    { today: new Date("2026-11-02T12:00:00Z") },
  );
  const merged = mergeDocuments(base, local, remote, "local");
  assert.equal(merged.data.measurements.length, 2);
  assert.equal(merged.data.customExercises.length, 1);
  validateState(JSON.parse(JSON.stringify(merged.data)), [], []);
  assert.throws(
    () => addPersonalExercise(local, [], { ...exercise, name: "HOME PRESS" }),
    /already exists/,
  );
});
test("routine requests exclude profile identity/measurements and reject invented or unavailable equipment", () => {
  const p = {
    frequency: 1,
    goals: ["Build muscle"],
    equipment: "Bodyweight only",
    availableEquipment: ["Bodyweight"],
    anythingElse: "Short sessions",
    firstName: "Private",
  };
  const payload = routinePayload(p, [
    { name: "Push Ups", type: "Push", majorMuscle: "Chest" },
  ]);
  assert.equal(payload.firstName, undefined);
  assert.equal(payload.profile, undefined);
  const result = {
    name: "Simple",
    summary: "Start steadily.",
    workouts: [
      { name: "Full body", exerciseType: "Full Body", exercises: ["Push Ups"] },
    ],
  };
  assert.equal(
    generatedRoutine(result, p, [
      { name: "Push Ups", type: "Push", majorMuscle: "Chest" },
    ]).workouts.length,
    1,
  );
  assert.throws(
    () =>
      generatedRoutine(result, p, [
        { name: "Push Ups", type: "Push", equipment: "Dumbbells" },
      ]),
    /equipment/,
  );
  assert.throws(() => generatedRoutine(result, p, []), /outside your library/);
  assert.equal(equipmentFor({ name: "Goblet Squat" }), "Dumbbells");
});
test("greetings vary during the day and use first names without requiring personal details", () => {
  const p = { firstName: "Alex" },
    messages = [6, 12, 18].map((hour) =>
      greeting(p, new Date(2026, 10, 29, hour)),
    );
  assert.ok(new Set(messages).size > 1);
  assert.ok(messages.some((s) => s.includes("Alex")));
  assert.equal(typeof greeting({}), "string");
});

test("an AI draft replacement keeps the old draft if device storage fails", () => {
  const state = freshState();
  const e = addPersonalExercise(state, [], exercise);
  const routine = createRoutine("custom", 1);
  routine.scheduleEnabled = false;
  addExercise(routine.workouts[0], e.name);
  const key = draftKey("tester"),
    old = "old unfinished draft";
  const disk = {
    getItem: (k) => (k === key ? old : null),
    setItem() {
      throw Error("Storage full");
    },
  };
  const initial = {
    phase: 2,
    name: routine.name,
    count: 1,
    format: "custom",
    routine,
  };
  assert.throws(
    () => replaceRoutineDraft(disk, "tester", "new", old, initial, [e]),
    /Storage full/,
  );
  assert.equal(disk.getItem(key), old);
});
