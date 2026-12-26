import { legacyExercises } from "./exercise-migration-map.js";

const byName = new Map(legacyExercises.map(row => [row.old_name, row]));
const byID = new Map(legacyExercises.flatMap(row => [[row.old_id, row], [row.old_local_id, row]]));
const LEGACY_NAME = "Leg Curls";
const LEGACY_REPLACEMENT = "Seated Leg Curl";
export const EXERCISE_CATALOG_VERSION = 2;
export function revisedCatalog(exercises) {
  return exercises.some(e => e.id === "a77b57a8-ea00-4202-9b69-f759efda085e");
}
function mappedName(name, current = false) {
  const item = byName.get(name);
  if (!item) return name;
  return item.action === "delete" ? (current ? LEGACY_REPLACEMENT : null) : item.new_name;
}

export function migrateLegacySet(row, catalog) {
  if (!revisedCatalog(catalog)) return row;
  const nameEntry = byName.get(row.exerciseName);
  const idEntry = row.exerciseID && byID.get(row.exerciseID);
  if (nameEntry && idEntry && nameEntry.new_name !== idEntry.new_name)
    throw Error("Exercise ID and name disagree on set " + row.setID);
  const entry = idEntry || nameEntry;
  if (entry?.action === "delete") return null;
  const name = entry?.new_name || row.exerciseName;
  const exercise = catalog.find(candidate => candidate.name === name);
  return exercise ? { ...row, exerciseName: name, exerciseID: exercise.id } : row;
}

function transformTemplate(template, current) {
  if (!template) return;
  const seen = new Set();
  template.items = template.items.flatMap(block => {
    const exercises = [...new Set(block.exercises.map(name => mappedName(name, current)).filter(Boolean))];
    if (!exercises.length) return [];
    for (const name of exercises) {
      if (seen.has(name)) throw Error("Review duplicate exercise in workout " + template.name + ": " + name);
      seen.add(name);
    }
    return [{ ...block, title: mappedName(block.title, current) || exercises[0], exercises }];
  });
}

function mergeSettings(rows) {
  const merged = new Map();
  for (const row of rows) {
    const name = mappedName(row.exerciseName);
    if (!name) continue;
    const old = merged.get(name);
    const next = { ...row, id: name, exerciseName: name };
    if (!old) { merged.set(name, next); continue; }
    const latest = Date.parse(next.updatedAt) > Date.parse(old.updatedAt) ? next : old;
    const earlier = latest === next ? old : next;
    const notes = [...new Set([old.setupNotes, next.setupNotes].filter(Boolean))];
    const preferences = [...new Set([old.preference, next.preference].filter(value => value && value !== "neutral"))];
    if (notes.length > 1 || preferences.length > 1 ||
        (old.guidancePreferences && next.guidancePreferences &&
          JSON.stringify(old.guidancePreferences) !== JSON.stringify(next.guidancePreferences)))
      throw Error("Review conflicting exercise settings for " + name);
    merged.set(name, {
      ...earlier, ...latest,
      setupNotes: notes[0] || "",
      preference: preferences[0] || latest.preference,
      guidancePreferences: latest.guidancePreferences || earlier.guidancePreferences,
    });
  }
  return [...merged.values()];
}

// Called on old local caches, imported journals and cloud documents before validation.
export function upgradeExerciseJournal(state, catalog) {
  if (!revisedCatalog(catalog) || state.exerciseCatalogVersion === EXERCISE_CATALOG_VERSION) return state;
  const next = structuredClone(state);
  const catalogByName = new Map(catalog.map(row => [row.name, row]));
  const syncedPersonal = new Set((next.customExercises || [])
    .filter(row => row.name === "Barbell Romanian Deadlift" || row.source === "master")
    .map(row => row.name));
  next.sets = next.sets.map(row => migrateLegacySet(row, catalog)).filter(Boolean);
  for (const key of ["skips", "aiRecommendations"]) {
    if (!next[key]) continue;
    next[key] = next[key].flatMap(row => {
      const name = mappedName(row.exerciseName);
      return name ? [{ ...row, exerciseName: name }] : [];
    });
  }
  next.replacements = next.replacements.flatMap(row => {
    const target = mappedName(row.replacementExerciseName);
    const original = mappedName(row.originalBlockName);
    if (!target || !original) throw Error("Review legacy Leg Curls replacement.");
    return [{ ...row, originalBlockName: original, replacementExerciseName: target }];
  });
  const settings = next.exerciseSettings || [];
  next.customExercises = (next.customExercises || []).filter(row => {
    if (row.name === LEGACY_NAME && row.source === "master") return false;
    const canonical = mappedName(row.name);
    if (!catalogByName.has(canonical)) return true;
    if (!syncedPersonal.has(row.name)) throw Error("Review personal exercise overlapping the revised catalog: " + row.name);
    if (row.source !== "master" && row.setupNotes?.trim()) {
      settings.push({ id: canonical, exerciseName: canonical, setupNotes: row.setupNotes,
        updatedAt: "2026-12-26T00:00:00.000Z" });
    }
    return false;
  });
  next.exerciseSettings = mergeSettings(settings);
  for (const routine of next.customRoutines || [])
    for (const workout of routine.workouts) transformTemplate(workout, true);
  for (const session of next.sessions) transformTemplate(session.templateSnapshot, !session.endedAt);
  const drafts = {};
  for (const [key, rows] of Object.entries(next.drafts || {})) {
    const separator = key.indexOf("|");
    const name = key.slice(separator + 1);
    const mapped = mappedName(name, true);
    const newKey = key.slice(0, separator + 1) + mapped;
    if (Object.hasOwn(drafts, newKey)) throw Error("Review overlapping unsaved exercise drafts.");
    drafts[newKey] = rows.map(row => {
      const exercise = catalogByName.get(mapped);
      const updated = exercise && row.exerciseID ? { ...row, exerciseID: exercise.id } : row;
      if (name === LEGACY_NAME) {
        delete updated.recommendationID;
        delete updated.recommendationSlot;
      }
      return updated;
    });
  }
  next.drafts = drafts;
  next.exerciseCatalogVersion = EXERCISE_CATALOG_VERSION;
  return next;
}
