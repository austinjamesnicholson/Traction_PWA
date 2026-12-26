import { EFFORT_MODEL } from "../js/set-metadata.js";
export const REFERENCE_SESSIONS = [
  [
    "2026-11-20",
    [185, 185, 185],
    [8, 7, 6],
    [3, 4, 5],
    ["Felt strong", "Slower last rep", "Failed seventh rep"],
  ],
  [
    "2026-11-23",
    [185, 185, 185],
    [9, 8, 7],
    [3, 4, 5],
    ["Good bar control", "Clean reps", "Reached failure"],
  ],
  [
    "2026-11-27",
    [190, 190, 190],
    [8, 7, 5],
    [4, 4, 5],
    ["Increased weight", "Slightly shaky", "Failed sixth rep"],
  ],
  [
    "2026-11-30",
    [190, 190, 180],
    [6, 5, 7],
    [4, 5, 4],
    ["Poor sleep last night", "Feeling fatigued", "Reduced weight"],
  ],
  [
    "2026-12-04",
    [190, 190, 190],
    [9, 8, 6],
    [4, 4, 5],
    ["Feeling recovered", "Solid technique", "Reached failure"],
  ],
  [
    "2026-12-07",
    [195, 195, 195],
    [8, 7, 6],
    [4, 4, 5],
    ["New personal best", "Good control", "Failed seventh rep"],
  ],
];
export function referenceSets() {
  return REFERENCE_SESSIONS.flatMap(([date, weights, reps, efforts, notes]) =>
    weights.map((weight, i) => ({
      setID: `tester-analytics-${date}-${i + 1}`,
      sessionID: `tester-analytics-${date}`,
      exerciseID: "a77b57a8-ea00-4202-9b69-f759efda085e",
      exerciseName: "Barbell Bench Press",
      timestamp: `${date}T18:${String(5 + i * 3).padStart(2, "0")}:00.000Z`,
      entryOrder: i,
      setNumber: i + 1,
      setType: "working",
      weight,
      weightUnit: "lb",
      reps: reps[i],
      effort: efforts[i],
      effortScale: 5,
      effortModel: EFFORT_MODEL,
      notes: notes[i],
      completedAt: null,
      setStartedAt: null,
      restSeconds: null,
      restSource: "unavailable",
      prescribedRestSeconds: null,
      resistanceMode: "external",
      setupKey: "synthetic-reference-bench-v1",
      qualityFlags: [],
    })),
  );
}
export function addAnalyticsExamples(state, exercises) {
  for (const row of state.sets) {
    const exercise = exercises.find((e) => e.name === row.exerciseName);
    row.exerciseID ??= exercise?.id || null;
    row.weightUnit ??= "lb";
    row.setNumber ??=
      (row.entryOrder ??
        state.sets.filter(
          (s) =>
            s.sessionID === row.sessionID &&
            s.exerciseName === row.exerciseName &&
            s.timestamp < row.timestamp,
        ).length) + 1;
    row.setStartedAt ??= null;
    row.completedAt ??= null;
    row.restSeconds ??= null;
    row.restSource ??= "unavailable";
    row.prescribedRestSeconds ??= null;
    row.qualityFlags ??= [];
    // Historical setup and resistance must not be invented from today's settings.
    row.setupKey ??= null;
    row.resistanceMode ??= "unsupported";
  }
  for (const [date] of REFERENCE_SESSIONS) {
    const id = `tester-analytics-${date}`;
    if (!state.sessions.some((s) => s.sessionID === id))
      state.sessions.push({
        sessionID: id,
        templateName: "Analytics reference · fictional Bench Press",
        startedAt: date + "T18:00:00.000Z",
        endedAt: date + "T18:20:00.000Z",
      });
  }
  for (const set of referenceSets())
    if (!state.sets.some((s) => s.setID === set.setID)) state.sets.push(set);
  const timingID = "tester-analytics-timing";
  if (!state.sessions.some((s) => s.sessionID === timingID))
    state.sessions.push({
      sessionID: timingID,
      templateName: "Analytics timing & context · fictional",
      startedAt: "2026-11-18T18:00:00.000Z",
      endedAt: "2026-11-18T18:30:00.000Z",
    });
  const descriptions = [
    "Example warm-up: smooth reps.",
    "Example: two-minute measured rest.",
    "Example: stopped when technique changed; rest estimated.",
    "Example: stopped for discomfort; did not continue this exercise.",
    "Example of an interrupted dropset; timing unavailable.",
  ];
  for (let i = 0; i < 5; i++) {
    const setID = timingID + "-" + i;
    if (state.sets.some((s) => s.setID === setID)) continue;
    const timestamp = `2026-11-18T18:${String(2 + i * 3).padStart(2, "0")}:30.000Z`;
    state.sets.push({
      ...referenceSets()[0],
      setID,
      sessionID: timingID,
      setNumber: i + 1,
      entryOrder: i,
      weight: i === 0 ? 45 : 95,
      reps: i === 3 ? 3 : 8,
      effort: i === 0 ? 1 : 3,
      setType: i === 0 ? "warmUp" : i === 4 ? "dropSet" : "working",
      notes: descriptions[i],
      timestamp,
      completedAt: timestamp,
      setStartedAt:
        i === 2 ? null : new Date(Date.parse(timestamp) - 60000).toISOString(),
      restSeconds: i === 1 ? 120 : i === 2 ? 180 : null,
      restSource: i === 1 ? "measured" : i === 2 ? "estimated" : "unavailable",
      prescribedRestSeconds: 120,
      qualityFlags:
        i === 2
          ? ["technique"]
          : i === 3
            ? ["pain"]
            : i === 4
              ? ["interrupted"]
              : [],
    });
  }
}
