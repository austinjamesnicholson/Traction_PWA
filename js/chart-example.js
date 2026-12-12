export function exampleChartSets() {
  return [0, 1, 2].flatMap((day) =>
    [0, 1, 2].map((i) => ({
      setID: `preview-${day}-${i}`,
      sessionID: `preview-${day}`,
      exerciseName: "Example Bench Press",
      setNumber: i + 1,
      timestamp: `2026-12-${String(1 + day * 3).padStart(2, "0")}T18:0${i}:00Z`,
      weight: 100 + day * 5,
      reps: 10 - i,
      weightUnit: "lb",
      setType: "working",
      effort: 3 + i,
      effortScale: 5,
      effortModel: "rir-v1",
      notes: "Fictional example · not saved to your journal.",
    })),
  );
}
