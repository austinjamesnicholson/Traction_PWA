export const MAX_WORKOUT_TARGET_MINUTES = 1440;

export function validWorkoutTarget(minutes) {
  return minutes == null || (
    Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_WORKOUT_TARGET_MINUTES
  );
}

export function parseWorkoutTarget(value) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const minutes = Number(text);
  if (!validWorkoutTarget(minutes))
    throw Error(`Enter a whole number of minutes from 1 to ${MAX_WORKOUT_TARGET_MINUTES}, or leave it blank.`);
  return minutes;
}

export function workoutTargetField(minutes = null) {
  return `<label>Target duration (minutes, optional)<input name="durationTargetMinutes" type="number" inputmode="numeric" min="1" max="${MAX_WORKOUT_TARGET_MINUTES}" step="1" value="${validWorkoutTarget(minutes) ? minutes ?? "" : ""}" placeholder="e.g. 60"></label><p class="fine-print">Leave blank to track elapsed time without a target. You can change the target during the workout.</p>`;
}

export function workoutTiming(session, clock = Date.now()) {
  const start = Date.parse(session.startedAt);
  const end = session.endedAt == null ? Number(clock) : Date.parse(session.endedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  const elapsedSeconds = Math.max(0, Math.floor((end - start) / 1000));
  const targetSeconds = validWorkoutTarget(session.durationTargetMinutes) && session.durationTargetMinutes != null
    ? session.durationTargetMinutes * 60 : null;
  return {
    elapsedSeconds,
    targetSeconds,
    remainingSeconds: targetSeconds == null ? null : targetSeconds - elapsedSeconds,
    percent: targetSeconds == null ? null : Math.min(100, elapsedSeconds / targetSeconds * 100),
  };
}

export function formatWorkoutClock(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remainder = String(seconds % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${remainder}` : `${minutes}:${remainder}`;
}

export function workoutTimerText(timing) {
  const elapsed = formatWorkoutClock(timing.elapsedSeconds);
  if (timing.targetSeconds == null) return { elapsed: `${elapsed} elapsed`, remaining: "" };
  const remaining = timing.remainingSeconds;
  return {
    elapsed: `${elapsed} / ${formatWorkoutClock(timing.targetSeconds)}`,
    remaining: remaining === 0 ? "Target reached" : remaining > 0
      ? `${formatWorkoutClock(remaining)} left`
      : `+${formatWorkoutClock(-remaining)} over`,
  };
}

export function workoutTargetResult(session) {
  const timing = workoutTiming(session);
  if (!session.endedAt || !timing || timing.targetSeconds == null) return "";
  const difference = timing.remainingSeconds;
  const result = difference === 0 ? "On target" : `${formatWorkoutClock(Math.abs(difference))} ${difference > 0 ? "under" : "over"} target`;
  return `Target ${session.durationTargetMinutes} min - ${result}`;
}
