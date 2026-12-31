import {
  METADATA_FIELDS,
  metadataOf,
  validateSetMetadata,
  restBefore,
  setupKey,
} from "./set-metadata.js";
import { setPounds } from "./display-settings.js";
import { equipmentFor } from "./personal-exercises.js";
import { effortValue } from "./training-context.js";
import { assertText } from "./text-limits.js";
import { uid, validSet, sessionSets } from "./model.js";
// A separate creation time for each row prevents batch saves from acquiring
// identical timestamps and changing order after cloud merges.
export function draftRows(rows, saved = [], clock = Date.now()) {
  let latest = Math.max(
    clock - 1,
    ...saved.map((s) => Date.parse(s.timestamp)).filter(Number.isFinite),
    ...rows.map((r) => Date.parse(r.timestamp)).filter(Number.isFinite),
  );
  return rows.map((row) => {
    const existing = row.setID
      ? saved.find((s) => s.setID === row.setID)
      : null;
    const timestamp = row.timestamp || existing?.timestamp;
    return {
      ...row,
      timestamp: Number.isFinite(Date.parse(timestamp))
        ? timestamp
        : new Date(++latest).toISOString(),
    };
  });
}
export function newDraft(rows = [], saved = [], clock = Date.now()) {
  return draftRows(
    [
      {
        id: uid(),
        setID: null,
        weight: "",
        reps: "",
        notes: "",
        effortScale: 5,
      },
    ],
    [...saved, ...rows],
    clock,
  )[0];
}
// These suggestions belong to device drafts, never to saved workout records.
// Keep a snapshot so a later AI refresh cannot silently change a pending set.
export function applyGuidanceDefaults(rows, recommendation, saved = []) {
  if (!recommendation) return false;
  const targets = recommendation.result.sets;
  const used = new Set();
  const reserve = (row) => {
    const source = row.guidanceDefault || saved.find((s) => s.setID === row.setID) || row;
    if (source.recommendationID === recommendation.id && Number.isInteger(source.recommendationSlot))
      used.add(source.recommendationSlot);
  };
  rows.forEach(reserve);
  let changed = false;
  for (const row of rows) {
    if (row.guidanceDefault?.recommendationID === recommendation.id) continue;
    const source = saved.find((s) => s.setID === row.setID);
    if (source?.recommendationID === recommendation.id) continue;
    const type = row.setType || source?.setType || (row.weight !== "" || row.reps !== "" ? "working" : null);
    const slot = targets.findIndex((t, i) => !used.has(i) && (!type || t.setType === type));
    if (slot < 0) continue;
    used.add(slot);
    if (row.setID || row.guidanceDefault) continue;
    const t = targets[slot];
    row.guidanceDefault = {
      recommendationID: recommendation.id,
      recommendationSlot: slot,
      weight: t.weight,
      reps: t.repsMin,
      repsMax: t.repsMax,
    };
    row.setType ||= t.setType;
    changed = true;
  }
  return changed;
}
export function resolveGuidanceRows(rows) {
  return rows.map((row) => ({
    ...row,
    weight: row.weight === "" ? (row.guidanceDefault?.weight ?? "") : row.weight,
    reps: row.reps === "" ? (row.guidanceDefault?.reps ?? "") : row.reps,
  }));
}
const entered = (value) => value != null && String(value).trim() !== "";
// A target, row timestamp, or set-type choice is not evidence of a performed
// set. Compare actual edits with saved rows, including deletions and reordering.
export function exerciseDraftHasChanges(rows, saved = []) {
  if (!Array.isArray(rows)) return true;
  const savedIDs = saved.map((s) => s.setID);
  const rowIDs = rows.filter((r) => r.setID).map((r) => r.setID);
  if (JSON.stringify(rowIDs) !== JSON.stringify(savedIDs)) return true;
  return rows.some((row) => {
    const existing = saved.find((s) => s.setID === row.setID);
    if (!existing) return [row.weight, row.reps, row.notes, row.effort,
      row.setStartedAt, row.completedAt, row.prescribedRestSeconds, row.restSeconds]
      .some(entered) || Boolean(row.qualityFlags?.length);
    if (!entered(row.weight) || !entered(row.reps) ||
      Number(row.weight) !== Number(setPounds(existing)) ||
      Number(row.reps) !== Number(existing.reps) ||
      (row.notes || "") !== (existing.notes || "") ||
      (entered(row.effort) ? Number(row.effort) : null) !==
        (entered(existing.effort) ? Number(existing.effort) : null) ||
      (entered(row.effort) && (row.effortScale || 10) !== (existing.effortScale || 10)) ||
      (row.setType || "working") !== (existing.setType || "working")) return true;
    return METADATA_FIELDS.filter((k) => k !== "weightUnit" &&
      (k !== "effortModel" || entered(row.effort) || entered(existing.effort))).some((k) => {
      if (row[k] === undefined) return false;
      const normalize = (v) => k === "qualityFlags" ? [...(v || [])].sort()
        : k === "restSource" ? v || "unavailable" : v ?? null;
      return JSON.stringify(normalize(row[k])) !== JSON.stringify(normalize(existing[k]));
    });
  });
}
export function commitExerciseSets(
  state,
  sessionID,
  exerciseName,
  rows,
  exercise = null,
) {
  rows = resolveGuidanceRows(rows);
  rows.forEach((r) => {
    validateSetMetadata(r);
    assertText(r.notes, 2000, "Set notes");
    effortValue(r.effort, r.effortScale || 10);
    if (
      r.setType != null &&
      !["warmUp", "working", "dropSet"].includes(r.setType)
    )
      throw Error("Invalid set type.");
  });
  if (rows.some((r) => !validSet(r.weight, r.reps)))
    throw new Error(
      "Enter a valid weight and whole-number rep count for every set.",
    );
  const before = sessionSets(state, sessionID, exerciseName);
  const normalized = draftRows(rows, before);
  const kept = new Set(normalized.map((r) => r.setID).filter(Boolean));
  state.sets = state.sets.filter(
    (r) =>
      r.sessionID !== sessionID ||
      r.exerciseName !== exerciseName ||
      kept.has(r.setID),
  );
  let changed = before.length !== rows.length;
  let nextNumber = Math.max(0, ...before.map((s, i) => s.setNumber || i + 1));
  for (const [index, row] of normalized.entries()) {
    const existing = state.sets.find(
      (s) =>
        s.setID === row.setID &&
        s.sessionID === sessionID &&
        s.exerciseName === exerciseName,
    );
    const equipment = exercise ? equipmentFor(exercise) : "Other";
    const mode = /assisted/i.test(exerciseName)
      ? "assisted"
      : equipment === "Bodyweight" && !/bench press/i.test(exerciseName)
        ? "bodyweight"
        : ["Other", "Resistance bands"].includes(equipment)
          ? "unsupported"
          : "external";
    const rest = restBefore(normalized[index - 1], row);
    const values = {
      ...metadataOf(existing || {}),
      ...metadataOf(row),
      exerciseID: existing?.exerciseID || exercise?.id || null,
      weightUnit: "lb",
      setNumber: existing?.setNumber || (existing ? index + 1 : ++nextNumber),
      setupKey: existing
        ? (existing.setupKey ?? null)
        : setupKey(
            state.exerciseSettings?.find((s) => s.exerciseName === exerciseName)
              ?.setupNotes || "",
          ),
      resistanceMode: existing
        ? existing.resistanceMode || "unsupported"
        : mode,
      setStartedAt:
        row.setStartedAt !== undefined
          ? row.setStartedAt
          : (existing?.setStartedAt ?? null),
      completedAt:
        row.completedAt !== undefined
          ? row.completedAt
          : (existing?.completedAt ?? null),
      restSeconds: rest.restSeconds,
      restSource: rest.restSource,
      prescribedRestSeconds:
        row.prescribedRestSeconds ?? existing?.prescribedRestSeconds ?? null,
      qualityFlags: row.qualityFlags || existing?.qualityFlags || [],
      weight: Number(row.weight),
      reps: Number(row.reps),
      notes: row.notes,
      effort: effortValue(row.effort, row.effortScale || 10),
      effortScale: row.effortScale || 10,
      setType: row.setType || "working",
    };
    if (existing) {
      if (
        JSON.stringify(metadataOf(existing)) !==
          JSON.stringify(metadataOf(values)) ||
        existing.weight !== values.weight ||
        existing.reps !== values.reps ||
        existing.notes !== values.notes ||
        (existing.effort ?? null) !== values.effort ||
        (existing.effortScale || 10) !== values.effortScale ||
        (existing.setType || "working") !== values.setType
      )
        changed = true;
      Object.assign(existing, values, { entryOrder: index });
    } else {
      changed = true;
      const snapshot = row.guidanceDefault;
      const recommendation = snapshot
        ? (state.aiRecommendations || []).find((r) => r.id === snapshot.recommendationID && r.sessionID === sessionID && r.exerciseName === exerciseName)
        : [...(state.aiRecommendations || [])]
        .filter(
          (r) => r.sessionID === sessionID && r.exerciseName === exerciseName,
        )
        .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt))[0];
      const linked = recommendation
        ? state.sets.filter((s) => s.recommendationID === recommendation.id)
        : [];
      const used = new Set(linked.map((s) => s.recommendationSlot));
      const match = recommendation?.result.sets.findIndex(
        (s, i) => s.setType === values.setType && !used.has(i),
      );
      const slot =
        snapshot && recommendation && !used.has(snapshot.recommendationSlot)
          ? snapshot.recommendationSlot
          : match >= 0
          ? match
          : Math.max(
              recommendation?.result.sets.length || 0,
              ...linked.map((s) => s.recommendationSlot + 1),
            );
      state.sets.push({
        ...(recommendation
          ? { recommendationID: recommendation.id, recommendationSlot: slot }
          : {}),
        setID: uid(),
        sessionID,
        exerciseName,
        ...values,
        timestamp: row.timestamp,
        recordedAt: new Date().toISOString(),
        entryOrder: index,
      });
    }
  }
  delete state.drafts[sessionID + "|" + exerciseName];
  return changed;
}
