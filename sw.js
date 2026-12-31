// Production builds stamp the exact commit. Increment the fallback for local builds.
const BUILD_COMMIT = null;
const CACHE = BUILD_COMMIT ? "traction-shell-" + BUILD_COMMIT : "traction-shell-v51";
const ASSETS = [
  "./js/social-model.js",
  "./js/social-controller.js",
  "./js/views/social.js",
  "./js/views/group-retention-chart.js",
  "./css/social.css",
  "./js/app-version.js",
  "./js/HSE-calculation.js",
  "./js/analytics/muscle-config.js",
  "./js/analytics/muscle-involvement.js",
  "./js/analytics/muscle-analytics.js",
  "./js/views/muscle-analytics.js",
  "./css/muscle-analytics.css",
  "./js/exercise-migration.js",
  "./js/exercise-migration-map.js",
  "./js/tutorial.js",
  "./css/tutorial.css",
  "./icons/buttonReplace.svg",
  "./icons/buttonSkip.svg",
  "./icons/buttonUndoReplace.svg",
  "./icons/buttonUndoSkip.svg",
  "./js/workout-completion.js",
  "./js/workout-timer.js",
  "./js/workout-card-data.js",
  "./js/views/workout-recap-cards.js",
  "./js/views/workout-muscle-map.js",
  "./css/workout-recap-cards.css",
  "./js/ai-sharing.js",
  "./js/views/settings-general.js",
  "./js/views/settings-ai.js",
  "./js/views/routine-preferences.js",
  "./js/keyboard-navigation.js",
  "./js/display-settings.js",
  "./js/routine-period.js",
  "./js/chart-example.js",
  "./js/views/chart-settings.js",
  "./icons/brand-wordmark.svg",
  "./icons/brand-lockup.svg",
  "./icons/sets/warmup.svg",
  "./icons/sets/working.svg",
  "./icons/sets/dropset.svg",
  "./icons/nav-home.svg",
  "./icons/nav-workout.svg",
  "./icons/nav-routines.svg",
  "./icons/nav-history.svg",

  "./",
  "./index.html",
  "./css/styles.css",
  "./css/routines.css",
  "./css/exercise-entry.css",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/settings-gear.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-1024.png",
  "./icons/maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./data/exercises.json",
  "./data/templates.json",
  "./js/app.js",
  "./js/set-metadata.js",
  "./js/analytics/config.js",
  "./js/analytics/estimated-strength.js",
  "./js/analytics/session-summary.js",
  "./js/analytics/index.js",
  "./js/text-limits.js",
  "./js/exercise-settings.js",
  "./js/views/setup-notes.js",
  "./js/profile-model.js",
  "./js/personal-exercises.js",
  "./js/cloud-services.js",
  "./js/ai-routines.js",
  "./js/views/profile.js",
  "./js/views/feedback.js",
  "./js/views/exercises.js",
  "./js/views/ai-routine.js",
  "./js/store.js",
  "./js/model.js",
  "./js/schedule.js",
  "./js/views/week-settings.js",
  "./js/views/routine-schedule.js",
  "./js/session-editor.js",
  "./js/routines.js",
  "./js/routine-draft.js",
  "./js/routine-drag.js",
  "./js/exercise-catalog.js",
  "./js/icons.js",
  "./js/views/routine-builder.js",
  "./js/views/routine-editor.js",
  "./js/views/exercise-picker.js",
  "./js/views/personal-exercise-form.js",
  "./js/exercise-log.js",
  "./js/training-context.js",
  "./js/sounds.js",
  "./js/views/recommendation-card.js",
  "./js/views/guidance-table.js",
  "./js/ui.js",
  "./js/pwa.js",
  "./js/charts.js",
  "./js/charts/strength-data.js",
  "./js/charts/strength-svg.js",
  "./js/charts/strength-history.js",
  "./js/charts/retained-strength.js",
  "./css/strength-history.css",
  "./js/config.js",
  "./js/cloud.js",
  "./js/sync.js",
  "./js/vendor/supabase.js",
  "./js/views/account.js",
  "./js/recommendations.js",
  "./js/views/dashboard.js",
  "./js/views/workouts.js",
  "./js/views/workout-card.js",
  "./js/views/hub.js",
  "./js/views/set-entry.js",
  "./js/views/history.js",
  "./js/views/library.js",
  "./js/views/settings.js",
];
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const requests = ASSETS.map(asset => {
      const url = new URL(asset, self.registration.scope);
      if (BUILD_COMMIT) url.searchParams.set("release", BUILD_COMMIT);
      return new Request(url, { cache: "reload" });
    });
    try {
      await cache.addAll(requests);
      if (BUILD_COMMIT) {
        const version = await cache.match(new URL("./js/app-version.js", self.registration.scope), { ignoreSearch: true });
        if (!version || !(await version.text()).includes(`export const APP_COMMIT = "${BUILD_COMMIT}";`))
          throw Error("Release files are not ready. Retry the update.");
      }
    } catch (error) {
      if (BUILD_COMMIT) await caches.delete(CACHE);
      throw error;
    }
  })());
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const prefix = new URL(self.registration.scope).pathname;
      const keys = await caches.keys();
      // Cache Storage is origin-wide; never delete another app's caches (e.g. Waypoint).
      for (const key of keys)
        if (key.startsWith("traction-shell-") && key !== CACHE) {
          const cache = await caches.open(key);
          const entries = await cache.keys();
          if (
            entries.some((request) =>
              new URL(request.url).pathname.startsWith(prefix),
            )
          )
            await caches.delete(key);
        }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  const base = new URL(self.registration.scope);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname))
    return;
  // Never cache authentication or AI responses; only the explicit app shell.
  const relative = "./" + url.pathname.slice(base.pathname.length);
  if (!ASSETS.includes(relative) && event.request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (event.request.mode === "navigate")
        return (
          (await cache.match(new URL("./index.html", base), { ignoreSearch: true })) ||
          fetch(event.request)
        );
      return (
        (await cache.match(event.request, { ignoreSearch: true })) ||
        fetch(event.request)
      );
    })(),
  );
});
