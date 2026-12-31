import { createTutorial } from "./tutorial.js";
import { createSocial } from "./social-controller.js";
import { friendsPage, groupPage, bindSocial } from "./views/social.js";
import { bindCharts } from "./charts/strength-history.js";
import { installKeyboardNavigation } from "./keyboard-navigation.js";
import { openFeedback } from "./views/feedback.js";
import { exercisesPage, bindExercisesPage } from "./views/exercises.js";
import { aiRoutinePage, bindAIRoutine } from "./views/ai-routine.js";
import { allExercises } from "./personal-exercises.js";
import { ageOn } from "./profile-model.js";
import { STORAGE_KEY } from "./store.js";
import { createCloud } from "./cloud.js";
import { clearRecommendations } from "./recommendations.js";
import { listRoutines, listTemplates } from "./routines.js";
import { routinePage, bindRoutinePage } from "./views/routine-builder.js";
import { workoutTiming, workoutTimerText, workoutTargetField, parseWorkoutTarget } from "./workout-timer.js";
import { empty, notify, download, modal } from "./ui.js";
import { setupPWA, activateUpdate } from "./pwa.js";
import { dashboard, bindDashboard } from "./views/dashboard.js";
import { muscleAnalyticsPage, bindMuscleAnalytics, refreshMuscleAnalytics } from "./views/muscle-analytics.js";
import {
  workouts,
  bindWorkouts,
  session,
  bindSession,
} from "./views/workouts.js";
import { hub, bindHub, hasUnsavedChanges, clearDirty } from "./views/hub.js";
import { workoutRecapPage, bindWorkoutRecapCards } from "./views/workout-recap-cards.js";
import { history, bindHistory, database, bindEdit } from "./views/history.js";
import {
  profile,
  bindProfile,
  settings,
  bindSettings,
} from "./views/settings.js";
const main = document.querySelector("#main");
installKeyboardNavigation();
const tutorial = createTutorial(main);
try {
  const [exercises, templates] = await Promise.all(
    ["exercises", "templates"].map(async (name) => {
      const response = await fetch("./data/" + name + ".json");
      if (!response.ok)
        throw new Error(
          "Exercise library unavailable. Open the app online and try again.",
        );
      return response.json();
    }),
  );
  exercises.sort((a, b) => a.name.localeCompare(b.name));
  const ctx = {
    store: null,
    cloud: null,
    builtinExercises: exercises,
    get exercises() {
      return allExercises(this.store?.state, exercises);
    },
    builtinTemplates: templates,
    get templates() {
      return listTemplates(this.store?.state, templates);
    },
    get routines() {
      return listRoutines(this.store?.state);
    },
    render,
    activateUpdate,
    routeKey: "",
  };
  const routes = {
    dashboard: [dashboard, bindDashboard],
    muscles: [muscleAnalyticsPage, bindMuscleAnalytics],
    workouts: [workouts, bindWorkouts],
    friends: [friendsPage, bindSocial],
    group: [groupPage, bindSocial],
    session: [session, bindSession],
    hub: [hub, bindHub],
    history: [history, bindHistory],
    recap: [workoutRecapPage, bindWorkoutRecapCards],
    database: [database, bindEdit],
    profile: [profile, bindProfile],
    settings: [settings, bindSettings],
    routines: [
      (ctx, action, id) =>
        action === "ai" ? aiRoutinePage(ctx) : routinePage(ctx, action, id),
      (ctx, action, id) =>
        action === "ai" ? bindAIRoutine(ctx) : bindRoutinePage(ctx, action, id),
    ],
    exercises: [exercisesPage, bindExercisesPage],
  };
  let started = false,
    owner = null,
    lastConflict = false;
  const cloud = createCloud({
    storage: localStorage,
    exercises,
    templates,
    onData() {
      if (!started) return;
      updateWorkoutStatus();
      const next = cloud.account?.id || null;
      if (owner !== next) {
        clearRecommendations();
        ctx.routineEditor = null;
        ctx.aiRoutineResult = null;
        ctx.muscleAnalyticsView = null;
        owner = next;
        ctx.social?.reset();
        clearDirty();
        location.hash = "#profile";
      } else if (
        ctx.routeKey === "routines/ai" ||
        (ctx.routineEditor && /^routines\/(new|edit)/.test(ctx.routeKey)) ||
        (/^(friends|group)(\/|$)/.test(ctx.routeKey) &&
          document.activeElement?.matches?.("input, select, textarea"))
      )
        return;
      render();
    },
    onStatus(status) {
      const node = document.querySelector("#account-status");
      if (node) node.textContent = status.message;
      const conflict = status.state === "conflict";
      if (
        started &&
        ctx.routeKey === "profile" &&
        cloud.account &&
        conflict !== lastConflict
      )
        render();
      lastConflict = conflict;
    },
  });
  ctx.cloud = cloud;
  ctx.store = cloud.store;
  ctx.social = createSocial(ctx);
  function updateWorkoutStatus() {
    const node = document.querySelector("#active-workout-status");
    if (!node) return;
    const active = ctx.store?.state.sessions.find((s) => !s.endedAt);
    node.hidden = !active;
    document.querySelectorAll('[data-page="workouts"]').forEach((link) => {
      link.href = active
        ? "#session/" + encodeURIComponent(active.sessionID)
        : "#workouts";
      link.classList.toggle("workout-in-progress", Boolean(active));
    });
    if (active) {
      const resume = document.querySelector("#active-workout-resume");
      resume.href = "#session/" + encodeURIComponent(active.sessionID);
      resume.textContent = active.templateName + " - Resume";
      updateWorkoutTimer();
    }
  }
  function updateWorkoutTimer() {
    const active = ctx.store?.state.sessions.find(s => !s.endedAt);
    if (!active) return;
    const timing = workoutTiming(active);
    if (!timing) return;
    const labels = workoutTimerText(timing);
    document.querySelector("#workout-timer-elapsed").textContent = labels.elapsed;
    document.querySelector("#workout-timer-remaining").textContent = labels.remaining;
    const progress = document.querySelector("#workout-timer-progress");
    progress.hidden = timing.percent == null;
    progress.value = timing.percent ?? 0;
    progress.classList.toggle("over-target", timing.remainingSeconds != null && timing.remainingSeconds < 0);
  }
  document.querySelector("#workout-target-edit").onclick = () => {
    const active = ctx.store.state.sessions.find(s => !s.endedAt);
    if (!active) return;
    const accountOwner = ctx.cloud?.account?.id || "device";
    modal("Workout duration target", workoutTargetField(active.durationTargetMinutes), data => {
      const minutes = parseWorkoutTarget(data.get("durationTargetMinutes"));
      if ((ctx.cloud?.account?.id || "device") !== accountOwner)
        throw Error("Your account changed. Reopen the workout.");
      const current = ctx.store.state.sessions.find(s => s.sessionID === active.sessionID && !s.endedAt);
      if (!current) throw Error("This workout is no longer active.");
      if ((current.durationTargetMinutes ?? null) !== minutes) {
        ctx.store.update(state => {
          const session = state.sessions.find(s => s.sessionID === active.sessionID && !s.endedAt);
          if (!session) throw Error("This workout is no longer active.");
          session.durationTargetMinutes = minutes;
        });
      }
      updateWorkoutTimer();
    }, "Save target");
  };
  if (document.querySelector("#feedback-button"))
    document.querySelector("#feedback-button").onclick = () =>
      openFeedback(ctx);
  function render() {
    try {
      let rawRoute = location.hash.slice(1);
      if (/^(access_token|error|refresh_token|type)=/.test(rawRoute)) {
        globalThis.history.replaceState(
          null,
          "",
          location.pathname + location.search + "#profile",
        );
        rawRoute = "profile";
      }
      if (rawRoute === "account") {
        globalThis.history.replaceState(
          null,
          "",
          location.pathname + location.search + "#profile",
        );
        rawRoute = "profile";
      }
      if (rawRoute === "library" || rawRoute.startsWith("library/")) {
        rawRoute = rawRoute.replace(/^library/, "history/exercises");
        globalThis.history.replaceState(
          null,
          "",
          location.pathname + location.search + "#" + rawRoute,
        );
      }
      const [page, ...args] = (rawRoute || "dashboard")
        .split("/")
        .map(decodeURIComponent);
      const routeKey = [page, ...args].join("/");
      const entryPanes = ".exercise-entry-reference, .exercise-entry-log";
      const scrollPositions = page === "hub" && ctx.routeKey === routeKey
        ? Array.from(main.querySelectorAll(entryPanes), (pane) => pane.scrollTop)
        : null;
      ctx.routeKey = routeKey;
      if (page !== "hub") clearDirty();
      updateWorkoutStatus();
      const route = routes[page];
      main.innerHTML = route
        ? route[0](ctx, ...args)
        : empty("Page not found", "Choose a page from the navigation.");
      route?.[1]?.(ctx, ...args);
      bindCharts(ctx);
      if (scrollPositions)
        main.querySelectorAll(entryPanes).forEach((pane, index) => {
          pane.scrollTop = scrollPositions[index] ?? 0;
        });
      const current = ["session", "hub", "friends", "group"].includes(page)
        ? "workouts"
        : ["database", "exercises", "recap"].includes(page)
          ? "history"
          : page === "muscles" ? "dashboard" : page;
      document.querySelectorAll("[data-page]").forEach((a) => {
        if (a.dataset.page === current) a.setAttribute("aria-current", "page");
        else a.removeAttribute("aria-current");
      });
      const tourPage = page === "group" && main.querySelector('[data-social="accept_group"]')
        ? "group_invited"
        : page === "friends" && main.querySelector('[data-form="create_group"]')
          ? "friends_connected"
          : page;
      tutorial.update(tourPage, routeKey, cloud.account?.id || "device");
      document.title =
        (page === "dashboard"
          ? "Overview"
          : page === "muscles" ? "Muscle analytics" : page[0].toUpperCase() + page.slice(1)) + " · Traction";
    } catch (error) {
      main.innerHTML = empty("This page could not open", error.message);
    }
  }
  window.addEventListener("hashchange", () => {
    document.querySelector("#modal").close();
    render();
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
    void ctx.social.refresh();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY)
      notify(
        "Another tab changed your journal. Reload this tab before saving.",
      );
  });
  window.addEventListener("beforeunload", (event) => {
    if (hasUnsavedChanges()) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  window.addEventListener("error", (event) => {
    if (event.error) notify(event.error.message);
  });
  window.addEventListener("unhandledrejection", (event) => {
    event.preventDefault();
    notify(event.reason?.message || "This action could not be completed.");
  });
  window.addEventListener("traction-account-change", () => {
    clearDirty();
    ctx.muscleAnalyticsView = null;
    ctx.social.reset();
    location.hash = "#profile";
    render();
  });
  document.addEventListener?.("visibilitychange", () => {
    if (!document.hidden && ctx.routeKey === "muscles") refreshMuscleAnalytics(ctx);
  });
  await cloud.start();
  const age = ageOn(ctx.store.state.profile.dateOfBirth);
  if (age !== null && ctx.store.state.profile.age !== age)
    ctx.store.update((s) => {
      s.profile.age = age;
    });
  owner = cloud.account?.id || null;
  started = true;
  render();
  void ctx.social.refresh();
  window.setInterval?.(() => void ctx.social.refresh(), 12000);
  window.setInterval?.(() => { if (!document.hidden) updateWorkoutTimer(); }, 1000);
  window.addEventListener("online", () => void ctx.social.refresh(true));
  window.addEventListener("offline", () => {
    if (ctx.routeKey.startsWith("group/")) render();
  });
  document.addEventListener?.("visibilitychange", () => {
    if (!document.hidden) {
      updateWorkoutTimer();
      void ctx.social.refresh();
    }
  });
  setupPWA();
  window.setInterval?.(() => {
    if (!document.hidden) {
      const age = ageOn(ctx.store.state.profile.dateOfBirth);
      if (age !== null && ctx.store.state.profile.age !== age)
        ctx.store.update((s) => {
          s.profile.age = age;
        });
    }
    if (ctx.routeKey === "dashboard" && !document.hidden) render();
    if (ctx.routeKey === "muscles" && !document.hidden) refreshMuscleAnalytics(ctx);
  }, 60000);
} catch (error) {
  main.innerHTML = `${empty("Your journal could not open", error.message)}<button class="secondary" id="recover">Export stored data</button><button class="secondary" id="retry">Reload app</button>`;
  document.querySelector("#recover").onclick = () =>
    download(
      "traction-recovery.json",
      localStorage.getItem(STORAGE_KEY) || "{}",
    );
  document.querySelector("#retry").onclick = () => location.reload();
}
