export const validDuration = (value) =>
  Number.isInteger(value) && value >= 1 && value <= 104;
export function belongsToRoutine(session, routine) {
  if (!routine || session.groupID) return false;
  if (session.routineID)
    return (
      session.routineID === routine.id ||
      (!!routine.archivedSource && session.routineID === routine.archivedSource)
    );
  return (routine.workouts || []).some(
    (w) =>
      w.id === session.templateID ||
      w.id === session.templateSnapshot?.id ||
      (session.templateSnapshot?.subtitle === routine.name &&
        w.name === session.templateName),
  );
}
export function routineStart(routine, sessions) {
  if (!routine) return null;
  if (routine.startedAt) return routine.startedAt;
  return (
    sessions
      .filter(
        (s) =>
          belongsToRoutine(s, routine) &&
          Number.isFinite(Date.parse(s.startedAt)),
      )
      .map((s) => s.startedAt)
      .sort((a, b) => Date.parse(a) - Date.parse(b))[0] || null
  );
}
export function routinePeriod(state, routine) {
  const start = routineStart(routine, state.sessions);
  return {
    start,
    sessionIDs: new Set(
      start
        ? state.sessions
            .filter(
              (s) =>
                belongsToRoutine(s, routine) &&
                Date.parse(s.startedAt) >= Date.parse(start),
            )
            .map((s) => s.sessionID)
        : [],
    ),
  };
}
export function recordRoutineStart(state, routineID, timestamp) {
  const routine = state.customRoutines.find((r) => r.id === routineID);
  if (routine && !routine.startedAt) {
    routine.startedAt = routineStart(routine, state.sessions) || timestamp;
    routine.updatedAt = timestamp;
  }
}
export function plannedEnd(routine, start) {
  if (!start || !validDuration(routine?.durationWeeks)) return null;
  const date = new Date(start);
  date.setDate(date.getDate() + routine.durationWeeks * 7);
  return date;
}
