import {
  routineSchedule,
  setScheduleDay,
  SUNDAY_ORDER,
  WEEKDAYS,
} from "../schedule.js";
import { esc } from "../ui.js";
export function scheduleMarkup(routine, editable = false) {
  const schedule = routineSchedule(routine);
  return `<section class="card routine-planner"><div class="section-head"><h2>Your weekly schedule</h2></div><div class="schedule-grid">${SUNDAY_ORDER.map(
    (index, day) => {
      const entry = schedule[index],
        workout = routine.workouts?.find((w) => w.id === entry.workoutID);
      return `<div class="schedule-day"><strong>${WEEKDAYS[day]}</strong>${editable ? `<label>Day type<select data-schedule-mode="${index}" aria-label="${WEEKDAYS[day]} day type">${["flexible", "fixed", "rest"].map((mode) => `<option value="${mode}" ${entry.mode === mode ? "selected" : ""}>${mode[0].toUpperCase() + mode.slice(1)}</option>`).join("")}</select></label>${entry.mode === "fixed" ? `<label>Workout<select data-schedule-workout="${index}" aria-label="${WEEKDAYS[day]} fixed workout">${routine.workouts.map((w) => `<option value="${esc(w.id)}" ${entry.workoutID === w.id ? "selected" : ""}>${esc(w.name)}</option>`).join("")}</select></label>` : `<small>${entry.mode === "rest" ? "No planned workout" : "Next in the rotation"}</small>`}` : `<span>${entry.mode === "fixed" ? esc(workout?.name || "Choose a workout") : entry.mode === "rest" ? "Rest" : "Flexible"}</span>`}</div>`;
    },
  ).join(
    "",
  )}</div><p class="fine-print">Flexible follows the routine in order whenever you train. Fixed selects a workout for that weekday and does not advance the Flexible rotation. Rest has no planned workout.</p></section>`;
}
export function bindSchedule(routine, mutate) {
  document.querySelectorAll("[data-schedule-mode]").forEach((select) => {
    select.onchange = () =>
      mutate(() =>
        setScheduleDay(
          routine,
          Number(select.dataset.scheduleMode),
          select.value,
          select.value === "fixed" ? routine.workouts[0].id : undefined,
        ),
      );
  });
  document.querySelectorAll("[data-schedule-workout]").forEach((select) => {
    select.onchange = () =>
      mutate(() =>
        setScheduleDay(
          routine,
          Number(select.dataset.scheduleWorkout),
          "fixed",
          select.value,
        ),
      );
  });
}
