import { validDuration } from "./routine-period.js";
import { validateDisplaySettings } from "./display-settings.js";
import { validAISharing } from "./ai-sharing.js";
import { validWeekView } from "./schedule.js";
import { validGuidance } from "./training-context.js";
import { uid, now } from "./model.js";
export function ageOn(dob, today = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob || "")) return null;
  const birth = new Date(dob + "T12:00:00"),
    parts = dob.split("-").map(Number);
  if (
    !Number.isFinite(+birth) ||
    birth.getFullYear() !== parts[0] ||
    birth.getMonth() + 1 !== parts[1] ||
    birth.getDate() !== parts[2] ||
    dob >
      [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0"),
      ].join("-")
  )
    return null;
  return (
    today.getFullYear() -
    birth.getFullYear() -
    (today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())
      ? 1
      : 0)
  );
}
export function bodyMetrics(feet, inches, weight) {
  if ([feet, inches, weight].some((v) => v === "" || v == null)) return null;
  const height = Number(feet) * 12 + Number(inches),
    pounds = Number(weight);
  if (
    !Number.isInteger(Number(feet)) ||
    Number(feet) < 0 ||
    Number(feet) > 9 ||
    !Number.isFinite(Number(inches)) ||
    Number(inches) < 0 ||
    Number(inches) >= 12 ||
    height < 24 ||
    height > 108 ||
    !Number.isFinite(pounds) ||
    pounds <= 0 ||
    pounds > 1500
  )
    return null;
  return {
    heightInches: height,
    weightLb: pounds,
    bmi:
      Math.round(((pounds * 0.45359237) / (height * 0.0254) ** 2) * 100) / 100,
  };
}
export function saveProfile(
  state,
  input,
  { forceMeasurement = false, today = new Date() } = {},
) {
  const p = { ...state.profile };
  delete p.gender;
  if (input.sex !== undefined) {
    if (!["", "Male", "Female"].includes(input.sex))
      throw Error("Choose Male or Female, or leave Sex blank.");
    p.sex = input.sex;
  }
  if (input.experience !== undefined) {
    const g = {
      experience: input.experience,
      ...(input.preferenceMode ? { preferenceMode: input.preferenceMode } : {}),
      workingSets: Number(input.workingSets),
      warmupSets: Number(input.warmupSets),
    };
    if (!validGuidance(g))
      throw Error("Choose valid experience and set counts.");
    p.guidancePreferences = g;
  }
  for (const k of ["firstName", "lastName", "dateOfBirth", "sex"])
    if (input[k] !== undefined) p[k] = String(input[k]).trim();
  if ((p.firstName || "").length > 80 || (p.lastName || "").length > 80)
    throw Error("Keep names under 80 characters.");
  if (p.dateOfBirth) {
    const age = ageOn(p.dateOfBirth, today);
    if (age === null || age > 125) throw Error("Enter a valid date of birth.");
    p.age = age;
  } else if (input.dateOfBirth !== undefined) p.age = "";
  for (const k of ["feet", "inches", "weight"])
    if (input[k] !== undefined) p[k] = String(input[k]);
  const hasAny = ["feet", "inches", "weight"].some((k) => p[k] !== ""),
    metrics = bodyMetrics(p.feet, p.inches, p.weight);
  if (forceMeasurement && !metrics)
    throw Error("Enter height and weight before logging a measurement.");
  if (hasAny && !metrics)
    throw Error(
      "Enter height and a positive weight, or leave all body metrics blank.",
    );
  const changed = ["feet", "inches", "weight"].some(
    (k) => String(p[k]) !== String(state.profile[k]),
  );
  if (
    metrics &&
    (forceMeasurement || changed || !(state.measurements || []).length)
  ) {
    const timestamp = input.measuredAt
      ? new Date(input.measuredAt).toISOString()
      : today.toISOString();
    if (new Date(timestamp) > today)
      throw Error("Measurement time cannot be in the future.");
    state.measurements ||= [];
    state.measurements.push({ id: uid(), timestamp, ...metrics });
    const latest = [...state.measurements].sort(
      (a, b) => new Date(b.timestamp) - new Date(a.timestamp),
    )[0];
    p.feet = String(Math.floor(latest.heightInches / 12));
    p.inches = String(latest.heightInches % 12);
    p.weight = String(latest.weightLb);
    p.metricsUpdatedAt = latest.timestamp;
  }
  p.updatedAt = now();
  state.profile = p;
}
export function validateProfileExtras(state) {
  const p = state.profile;
  validateDisplaySettings(p);
  if (p.aiSharing !== undefined && !validAISharing(p.aiSharing))
    throw Error("Invalid AI data-sharing preferences.");
  if (p.weekView !== undefined && !validWeekView(p.weekView))
    throw Error("Invalid home calendar settings.");
  delete p.gender;
  if (p.sex != null && !["", "Male", "Female"].includes(p.sex))
    throw Error("Invalid sex selection.");
  if (p.guidancePreferences && !validGuidance(p.guidancePreferences))
    throw Error("Invalid guidance preferences.");
  for (const k of ["firstName", "lastName"])
    if (p[k] != null && (typeof p[k] !== "string" || p[k].length > 80))
      throw Error("Invalid profile details.");
  if (
    p.dateOfBirth &&
    (ageOn(p.dateOfBirth) === null || ageOn(p.dateOfBirth) > 125)
  )
    throw Error("Invalid date of birth.");
  if (p.trainingPreferences) {
    const t = p.trainingPreferences;
    if (
      typeof t !== "object" ||
      (t.durationWeeks != null && !validDuration(t.durationWeeks)) ||
      !Number.isInteger(t.frequency) ||
      t.frequency < 1 ||
      t.frequency > 7 ||
      !Array.isArray(t.goals) ||
      t.goals.length < 1 ||
      t.goals.length > 6 ||
      t.goals.some((g) => typeof g !== "string" || g.length > 80) ||
      !["Commercial gym", "Home gym", "Bodyweight only"].includes(
        t.equipment,
      ) ||
      !Array.isArray(t.availableEquipment) ||
      t.availableEquipment.length > 10 ||
      t.availableEquipment.some(
        (e) => typeof e !== "string" || e.length > 80,
      ) ||
      typeof t.anythingElse !== "string" ||
      t.anythingElse.length > 2000
    )
      throw Error("Invalid training preferences.");
  }
  const rows = state.measurements || [];
  if (
    !Array.isArray(rows) ||
    rows.length > 5000 ||
    new Set(rows.map((r) => r?.id)).size !== rows.length
  )
    throw Error("Invalid measurement history.");
  for (const r of rows) {
    const m = bodyMetrics(
      Math.floor(r.heightInches / 12),
      r.heightInches % 12,
      r.weightLb,
    );
    if (
      typeof r.id !== "string" ||
      !r.id ||
      r.id.length > 100 ||
      !Number.isFinite(r.bmi) ||
      !Number.isFinite(Date.parse(r.timestamp)) ||
      !m ||
      Math.abs(m.bmi - r.bmi) > 0.02
    )
      throw Error("Invalid body measurement.");
  }
}
export function greeting(profile, date = new Date()) {
  const name = (profile.firstName || "").trim(),
    hour = date.getHours(),
    period = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const choices = [
    `Good ${period}${name ? ", " + name : ""}.`,
    name
      ? `Ready for your next session, ${name}?`
      : "Ready for your next session?",
    "Feeling motivated?",
    name ? `Keep showing up, ${name}.` : "Keep showing up.",
  ];
  return choices[(Math.floor(hour / 3) + date.getDate()) % choices.length];
}
