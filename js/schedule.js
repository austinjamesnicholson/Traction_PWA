export const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export const SUNDAY_ORDER = [6, 0, 1, 2, 3, 4, 5]; // Routine data retains its original Monday-first indexing.
export function validWeekView(p) {
  return (
    !!p &&
    typeof p === "object" &&
    !Array.isArray(p) &&
    Object.keys(p).every((k) => ["mode", "startDay"].includes(k)) &&
    ["rolling", "fixed"].includes(p.mode) &&
    Number.isInteger(p.startDay) &&
    p.startDay >= 0 &&
    p.startDay <= 6
  );
}
export function weekView(profile) {
  return validWeekView(profile?.weekView)
    ? profile.weekView
    : { mode: "rolling", startDay: 0 };
}
export function calendarDays(preference, today = new Date()) {
  const p = validWeekView(preference)
    ? preference
    : { mode: "rolling", startDay: 0 };
  const offset =
    p.mode === "rolling" ? -3 : -((today.getDay() - p.startDay + 7) % 7);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setHours(12, 0, 0, 0);
    d.setDate(today.getDate() + offset + i);
    return d;
  });
}
export const flexibleWeek = () =>
  Array.from({ length: 7 }, () => ({ mode: "flexible" }));
export function routineSchedule(routine) {
  return routine?.weeklySchedule || flexibleWeek();
}
export function validateSchedule(routine) {
  if (routine.weeklySchedule === undefined) return;
  const s = routine.weeklySchedule;
  if (
    !Array.isArray(s) ||
    s.length !== 7 ||
    s.some(
      (d) =>
        !d ||
        typeof d !== "object" ||
        Array.isArray(d) ||
        Object.keys(d).some((k) => !["mode", "workoutID"].includes(k)) ||
        !["flexible", "fixed", "rest"].includes(d.mode) ||
        (d.mode === "fixed"
          ? !routine.workouts.some((w) => w.id === d.workoutID)
          : d.workoutID !== undefined),
    )
  )
    throw Error(
      "Choose Flexible, Fixed with a valid workout, or Rest for each day.",
    );
}
export function setScheduleDay(routine, index, mode, workoutID) {
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index > 6 ||
    !["flexible", "fixed", "rest"].includes(mode)
  )
    throw Error("Invalid schedule day.");
  const next = structuredClone(routineSchedule(routine));
  next[index] = mode === "fixed" ? { mode, workoutID } : { mode };
  validateSchedule({ ...routine, weeklySchedule: next });
  routine.weeklySchedule = next;
}
export function nextFlexibleWorkout(routine, sessions, at = new Date()) {
  if (!routine) return null;
  const workouts = routine?.workouts || [];
  const completed = sessions
    .filter(
      (s) =>
        s.endedAt &&
        !s.cancelledAt &&
        Number.isFinite(Date.parse(s.endedAt)) &&
        Date.parse(s.endedAt) <= +at &&
        s.scheduleMode !== "fixed" &&
        (s.routineID === routine.id ||
          (routine.archivedSource && s.routineID === routine.archivedSource) ||
          (!s.routineID &&
            workouts.some(
              (w) =>
                w.id === s.templateID ||
                w.id === s.templateSnapshot?.id ||
                (s.templateSnapshot?.subtitle === routine.name &&
                  w.name === s.templateName),
            ))),
    )
    .sort(
      (a, b) =>
        Date.parse(b.endedAt) - Date.parse(a.endedAt) ||
        String(b.sessionID).localeCompare(String(a.sessionID)),
    );
  for (const s of completed) {
    let index = workouts.findIndex(
      (w) => w.id === s.templateID || w.id === s.templateSnapshot?.id,
    );
    if (
      index < 0 &&
      (s.routineID === routine.id ||
        (routine.archivedSource && s.routineID === routine.archivedSource) ||
        s.templateSnapshot?.subtitle === routine.name)
    )
      index = workouts.findIndex((w) => w.name === s.templateName);
    if (index >= 0) return workouts[(index + 1) % workouts.length];
  }
  return workouts[0] || null;
}
export function todayPlan(routine, sessions, at = new Date()) {
  if (!routine) return { mode: "rest", workout: null };
  const day = routineSchedule(routine)[(at.getDay() + 6) % 7];
  return {
    mode: day.mode,
    workout:
      day.mode === "rest"
        ? null
        : day.mode === "fixed"
          ? routine.workouts?.find((w) => w.id === day.workoutID) || null
          : nextFlexibleWorkout(routine, sessions, at),
  };
}
