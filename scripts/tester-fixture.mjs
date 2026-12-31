import { routineStart } from "../js/routine-period.js";
import { DEFAULT_AI_SHARING } from "../js/ai-sharing.js";
import { DEFAULT_CHART_OPTIONS } from "../js/display-settings.js";
import { flexibleWeek } from "../js/schedule.js";
import { sessionEditDraft } from "../js/session-editor.js";
import { addAnalyticsExamples } from "./analytics-fixture.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { freshState, validateState } from "../js/store.js";
import { allExercises, addPersonalExercise } from "../js/personal-exercises.js";
import { createRoutine, addExercise, asTemplate } from "../js/routines.js";
import { bodyMetrics, ageOn } from "../js/profile-model.js";
import {
  saveSetupNotes,
  saveExercisePreference,
  saveExerciseGuidance,
} from "../js/exercise-settings.js";
import { SKIP_REASONS } from "../js/model.js";
export const TESTER_EMAIL = "tester1@tractionworkout.com";
export function refreshTesterFixture(
  input,
  builtin,
  templates,
  { clock = new Date().toISOString() } = {},
) {
  const state = structuredClone(input),
    stamp = new Date(clock).toISOString();
  for (const [key, value] of Object.entries(freshState()))
    if (state[key] == null) state[key] = structuredClone(value);
  // A synthetic historical example only. It does not create social records or
  // invitations in the live database.
  const sampleGroupID = "f0000000-0000-4000-8000-000000000001";
  const sampleSessionID = "f0000000-0000-4000-8000-000000000002";
  if (!state.sessions.some(s => s.sessionID === sampleSessionID)) {
    const name = builtin[0].name;
    const startedAt = "2026-12-18T18:00:00.000Z";
    state.sessions.push({
      sessionID: sampleSessionID, groupID: sampleGroupID, groupPlanRevision: 1,
      templateID: "custom-group-" + sampleGroupID, templateName: "Example group workout (synthetic)",
      templateSnapshot: { id: "custom-group-" + sampleGroupID, name: "Example group workout (synthetic)",
        subtitle: "Group workout", exerciseType: "Full Body", items: [
          { id: "f0000000-0000-4000-8000-000000000003", title: name, subtitle: "", kind: "singleExercise", exercises: [name] },
        ] },
      startedAt, endedAt: "2026-12-18T18:25:00.000Z", scheduleMode: "manual",
    });
    state.sets.push({
      setID: "tester-group-example-set", sessionID: sampleSessionID, templateName: "Example group workout (synthetic)",
      exerciseName: name, weight: 50, reps: 10, notes: "Synthetic group example",
      timestamp: "2026-12-18T18:05:00.000Z", setType: "working", effort: 3, effortScale: 5, entryOrder: 0,
    });
  }
  const groups = new Map();
  for (const row of state.sets) {
    const key = row.sessionID + "|" + row.exerciseName;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  let groupIndex = 0;
  for (const rows of groups.values()) {
    rows.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
    rows.forEach((row, i) => {
      // Only fill missing metadata. Existing scores retain their own scale.
      if (row.setType == null)
        row.setType =
          row.sessionID.startsWith("sample-") && i === 0 && row.weight > 0
            ? "warmUp"
            : "working";
      if (row.effort == null) {
        row.effort =
          row.setType === "warmUp" ? 1 + (groupIndex % 2) : Math.min(5, 2 + i);
        row.effortScale = 5;
      } else if (row.effortScale == null) row.effortScale = 10;
      row.entryOrder ??= i;
    });
    groupIndex++;
  }
  const p = state.profile;
  for (const [key, value] of Object.entries({
    firstName: "Tester",
    lastName: "Example",
    dateOfBirth: "1990-01-01",
    sex: "Male",
    feet: "5",
    inches: "10",
    weight: "180",
  }))
    if (p[key] == null || p[key] === "") p[key] = value;
  delete p.gender;
  p.age = ageOn(p.dateOfBirth, new Date(clock));
  p.guidancePreferences ||= {
    experience: "Intermediate",
    workingSets: 3,
    warmupSets: 1,
  };
  p.guidancePreferences.preferenceMode ??= "suggestion";
  for (const row of state.exerciseSettings)
    if (row.guidancePreferences) row.guidancePreferences.preferenceMode ??= "rule";
  p.trainingPreferences ||= {
    frequency: 3,
    goals: ["Build muscle"],
    equipment: "Commercial gym",
    availableEquipment: [
      "Bodyweight",
      "Dumbbells",
      "Barbell",
      "Stack & pin machine",
      "Smith machine",
      "Cable machine",
    ],
    anythingElse:
      "Example preference: a balanced routine with familiar exercises.",
  };
  p.updatedAt ||= stamp;
  const metric = bodyMetrics(p.feet, p.inches, p.weight);
  if (metric) {
    const earliest = state.measurements.length
      ? Math.min(...state.measurements.map((r) => Date.parse(r.timestamp)))
      : Date.parse(clock);
    for (let i = 0; i < 3; i++) {
      const id = "tester-demo-measurement-" + i;
      if (state.measurements.some((r) => r.id === id)) continue;
      const weight = metric.weightLb + 4 - i * 2;
      state.measurements.push({
        id,
        timestamp: new Date(earliest - (21 - i * 7) * 86400000).toISOString(),
        ...bodyMetrics(p.feet, p.inches, weight),
      });
    }
    p.metricsUpdatedAt ||= stamp;
  }
  let personal = state.customExercises.find(
    (e) => e.name === "Tester Cable Row",
  );
  if (!personal) {
    personal = addPersonalExercise(state, builtin, {
      name: "Tester Cable Row",
      majorMuscle: "Back",
      minorMuscle: "Biceps",
      type: "Pull",
      equipment: "Cable machine",
      setupNotes: "",
    });
    personal.description =
      "Example personal exercise for testing custom-library workflows.";
  }
  const exercises = allExercises(state, builtin);
  exercises.forEach((e, i) => {
    const existing = state.exerciseSettings.find(
      (r) => r.exerciseName === e.name,
    );
    if (!existing) {
      saveSetupNotes(
        state,
        e.name,
        "Example setup: use a comfortable position and record your own settings.",
      );
      saveExercisePreference(
        state,
        e.name,
        i === 0
          ? "favorite"
          : i === exercises.length - 1
            ? "dislike"
            : "neutral",
      );
    }
  });
  if (
    !state.exerciseSettings.find((e) => e.exerciseName === personal.name)
      ?.guidancePreferences
  )
    saveExerciseGuidance(state, personal.name, {
      preferenceMode: "rule",
      workingSets: 3,
      warmupSets: 1,
    });
  const names = ["Dumbbell Bench Press", "Pec Deck Fly", "Plank"].filter(
    (n) => exercises.some((e) => e.name === n),
  );
  let routine = state.customRoutines.find(
    (r) => r.id === "routine-tester-demo",
  );
  if (!routine) {
    routine = createRoutine("fullbody", 1, "Tester Example Routine");
    routine.id = "routine-tester-demo";
    routine.scheduleEnabled = false;
    routine.createdAt = stamp;
    routine.updatedAt = stamp;
    const w = routine.workouts[0];
    w.id = "custom-tester-demo";
    w.name = "Tester Example Workout";
    addExercise(w, personal.name);
    routine.days = Array(7).fill(null);
    for (const n of names.filter((_, i) => i !== 1)) addExercise(w, n);
    if (names.length > 1)
      addExercise(
        w,
        names[1],
        w.items.find((b) => b.exercises.includes(names[0])).id,
      );
    // The alternate remains inside the pressing slot, not a separate exercise block.
    w.items = w.items.filter((b) => b.exercises[0] !== names[1]);
    state.customRoutines.push(routine);
  }
  const workout = routine.workouts[0];
  for (let week = 0; week < 3; week++) {
    const id = "tester-demo-session-" + week,
      start = new Date(Date.parse(clock) - (2 - week) * 7 * 86400000),
      end = new Date(+start + 40 * 60000);
    if (!state.sessions.some((s) => s.sessionID === id))
      state.sessions.push({
        sessionID: id,
        templateName: workout.name,
        startedAt: start.toISOString(),
        endedAt: end.toISOString(),
        templateSnapshot: asTemplate(workout, routine),
      });
    const recID = "tester-demo-guidance-" + week;
    const targets = [
      { setType: "warmUp", weight: 25, repsMin: 12, repsMax: 12 },
      { setType: "working", weight: 40 + week * 5, repsMin: 10, repsMax: 12 },
      { setType: "working", weight: 45 + week * 5, repsMin: 8, repsMax: 10 },
      { setType: "dropSet", weight: 30 + week * 5, repsMin: 10, repsMax: 12 },
    ].map((s) => ({ ...s, unit: "lb" }));
    if (!state.aiRecommendations.some((r) => r.id === recID))
      state.aiRecommendations.push({
        id: recID,
        sessionID: id,
        exerciseName: personal.name,
        generatedAt: new Date(+start + 60000).toISOString(),
        fingerprint: "sample",
        source: "sample",
        result: {
          headline: "Example guidance (synthetic)",
          summary:
            "Example targets for checking the comparison table and linked actual results.",
          sessionSuggestion: "",
          sets: targets,
        },
      });
    targets.forEach((target, i) => {
      const setID = `tester-demo-set-${week}-${i}`;
      if (state.sets.some((s) => s.setID === setID)) return;
      state.sets.push({
        setID,
        sessionID: id,
        exerciseName: personal.name,
        weight: target.weight + (week === 2 && i === 1 ? 2.5 : 0),
        reps: target.repsMax,
        notes: [
          "Example warm-up: smooth reps.",
          "Example working set: steady pace.",
          "Example working set: last reps slower.",
          "Example dropset: reduced weight.",
        ][i],
        effort: [1, 3, 4, 5][i],
        effortScale: 5,
        setType: target.setType,
        entryOrder: i,
        timestamp: new Date(+start + (4 + i * 3) * 60000).toISOString(),
        recommendationID: recID,
        recommendationSlot: i,
      });
    });
  }
  for (const skip of state.skips) skip.reason ??= "Other";
  const skipBlocks = workout.items.filter(
    (b) => !b.exercises.includes(personal.name),
  );
  SKIP_REASONS.forEach((reason, i) => {
    const skipID = "tester-demo-skip-" + i;
    if (state.skips.some((s) => s.skipID === skipID)) return;
    const sessionID = "tester-demo-session-" + (i % 3),
      block = skipBlocks[Math.floor(i / 3) % skipBlocks.length];
    state.skips.push({
      skipID,
      sessionID,
      templateName: workout.name,
      exerciseName: block.title,
      templateItemID: block.id,
      note: "Example skip reason for testing history.",
      reason,
      timestamp: state.sessions.find((s) => s.sessionID === sessionID)
        .startedAt,
    });
  });
  const alternate =
    exercises.find((e) => e.name === "Russian Twist") ||
    exercises.find((e) => e.name !== personal.name && e.type === "Core");
  const swappedBlock = skipBlocks.at(-1);
  if (
    !state.replacements.some(
      (r) => r.replacementID === "tester-demo-replacement",
    )
  )
    state.replacements.push({
      replacementID: "tester-demo-replacement",
      sessionID: "tester-demo-session-2",
      templateName: workout.name,
      originalBlockName: swappedBlock.title,
      templateItemID: swappedBlock.id,
      replacementExerciseName: alternate.name,
      timestamp: stamp,
    });
  for (let i = 0; i < 2; i++) {
    const setID = "tester-demo-alternate-set-" + i;
    if (state.sets.some((s) => s.setID === setID)) continue;
    state.sets.push({
      setID,
      sessionID: "tester-demo-session-2",
      exerciseName: alternate.name,
      weight: 0,
      reps: 12 - i * 2,
      notes: "Example alternate: comfortable pace.",
      effort: 3 + i,
      effortScale: 5,
      setType: "working",
      entryOrder: i,
      timestamp: new Date(
        Date.parse(clock) + (25 + i * 3) * 60000,
      ).toISOString(),
    });
  }
  addAnalyticsExamples(state, allExercises(state, builtin), { clock });
  const demo = state.sessions.find(
    (s) => s.sessionID === "tester-demo-session-0",
  );
  if (
    demo?.templateSnapshot &&
    demo.templateSnapshot.id !== "custom-session-" + demo.sessionID
  ) {
    const edited = sessionEditDraft(
      { ...demo, endedAt: null },
      templates,
      allExercises(state, builtin),
    );
    edited.items.reverse();
    const removable = edited.items.findIndex(
      (b) =>
        !state.sets.some(
          (s) =>
            s.sessionID === demo.sessionID &&
            b.exercises.includes(s.exerciseName),
        ),
    );
    if (removable >= 0) edited.items.splice(removable, 1);
    const extra = allExercises(state, builtin).find(
      (e) => !edited.items.some((b) => b.exercises.includes(e.name)),
    );
    if (extra)
      edited.items.push({
        id: "tester-session-extra-block",
        title: extra.name,
        subtitle: "Example: added to this workout only",
        kind: "singleExercise",
        exercises: [extra.name],
      });
    demo.templateSnapshot = edited;
  }
  state.profile.weightUnit ??= "lb";
  // Keep the example current with independent weight and date/session guides.
  state.profile.aiSharing = { ...DEFAULT_AI_SHARING, ...state.profile.aiSharing };
  const sampleGuidance = state.aiRecommendations.find(r => r.id === "tester-demo-guidance-0" && r.source === "sample");
  if (sampleGuidance?.result.summary === "Example targets for checking the comparison table and linked actual results.")
    sampleGuidance.result.summary = [
      "Most recent session: Synthetic example uses a moderate working load as the baseline.",
      "Earlier history: No earlier comparison is assumed.",
      "Current workout: Use the listed warm-up to prepare for the working sets.",
      "Progression: If the upper rep target is reached with sound technique and effort 3 or lower, consider a small increase next session."
    ].join("\n");
  for (const row of state.sets) {
    if (row.setID.startsWith("tester-demo-set-") && row.recordedAt == null)
      row.recordedAt = row.timestamp;
  }
  state.profile.chartOptions = {
    ...DEFAULT_CHART_OPTIONS,
    ...state.profile.chartOptions,
  };
  for (const r of state.customRoutines) {
    r.durationWeeks ??= 8;
    const start = routineStart(r, state.sessions);
    if (start) r.startedAt ??= start;
  }
  state.profile.weekView ??= { mode: "fixed", startDay: 0 };
  for (const r of state.customRoutines) r.weeklySchedule ??= flexibleWeek();
  const scheduledDemo = state.customRoutines.find(
    (r) => r.id === "routine-tester-demo",
  );
  if (
    scheduledDemo &&
    !scheduledDemo.workouts.some((w) => w.id === "custom-tester-rotation")
  ) {
    const e = builtin.find((e) => e.name === "Barbell Bench Press");
    scheduledDemo.workouts.push({
      id: "custom-tester-rotation",
      name: "Rotation example",
      type: "weightlifting",
      exerciseType: "Push",
      items: [
        {
          id: "tester-schedule-block",
          title: e.name,
          subtitle: "",
          kind: "singleExercise",
          exercises: [e.name],
        },
      ],
    });
    scheduledDemo.scheduleEnabled = false;
    scheduledDemo.weeklySchedule = [
      { mode: "flexible" },
      { mode: "fixed", workoutID: "custom-tester-rotation" },
      { mode: "flexible" },
      { mode: "rest" },
      { mode: "flexible" },
      { mode: "fixed", workoutID: scheduledDemo.workouts[0].id },
      { mode: "rest" },
    ];
  }
  for (const [week, minutes] of [45, 35, 40].entries()) {
    const session = state.sessions.find(s => s.sessionID === "tester-demo-session-" + week);
    if (session && !Object.hasOwn(session, "durationTargetMinutes")) session.durationTargetMinutes = minutes;
  }
  for (const session of state.sessions)
    session.scheduleMode ??=
      session.sessionID === "tester-demo-session-0"
        ? "flexible"
        : session.sessionID === "tester-demo-session-1"
          ? "fixed"
          : "manual";
  if (!state.sessions.some((s) => s.sessionID === "tester-cancelled-example"))
    state.sessions.push({
      sessionID: "tester-cancelled-example",
      templateName: "Canceled example · no completed workout",
      startedAt: "2026-12-10T18:00:00.000Z",
      endedAt: "2026-12-10T18:02:00.000Z",
      cancelledAt: "2026-12-10T18:02:00.000Z",
      scheduleMode: "manual",
    });
  validateState(state, builtin, templates);
  return state;
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output)
    throw Error(
      "Usage: node scripts/tester-fixture.mjs input.json output.json",
    );
  const wrapper = JSON.parse(await readFile(input, "utf8")),
    builtin = JSON.parse(
      await readFile(new URL("../data/exercises.json", import.meta.url)),
    ),
    templates = JSON.parse(
      await readFile(new URL("../data/templates.json", import.meta.url)),
    );
  const data = refreshTesterFixture(
    wrapper.data || wrapper,
    builtin,
    templates,
  );
  await writeFile(output, JSON.stringify({ revision: wrapper.revision, data }));
  console.log(
    JSON.stringify({
      sets: data.sets.length,
      sessions: data.sessions.length,
      customExercises: data.customExercises.length,
      customRoutines: data.customRoutines.length,
      measurements: data.measurements.length,
      settings: data.exerciseSettings.length,
      guidance: data.aiRecommendations.length,
      skips: data.skips.length,
      replacements: data.replacements.length,
    }),
  );
}
