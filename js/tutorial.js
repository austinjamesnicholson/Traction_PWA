const tours = {
  friends: [
    ['[data-form="set_name"]', "Your display name", "Choose the name you want friends to see."],
    ['[data-social="new_invite"]', "Invite a friend", "Share a single-use invitation code. Approve the request once your friend enters the code."],
    ['[data-form="claim_invite"]', "Connect using a code", "Enter the code your friend shared. They'll confirm the request."],
  ],
  friends_connected: [
    ['[data-form="create_group"]', "Start a group workout", "Choose friends and a saved workout or a blank plan."],
  ],
  group_invited: [
    ['[data-social="accept_group"]', "Accept a group invitation", "Review the plan and accept when you're ready. You choose what to share before starting."],
    ['.social-plan', "Shared exercise plan", "You can review the shared exercises before joining."],
  ],
  group: [
    ['[data-social="start"]', "Start your workout", "You log your own sets in your private workout journal."],
    ['[data-form="group_preferences"]', "Sharing preferences", "Choose whether your friends can see your completed blocks or an experimental strength trend."],
    ['.social-plan', "Shared exercise plan", "Your host can update upcoming exercises. Your saved sets and drafts stay private."],
  ],
  group_hub: [
    ['[data-group-timing="start"]:not(:disabled)', "Optional set timing", "If you want a comparable strength trend, tap Start timing just before the set and Finish timing when you complete it."],
    ['.group-set-flags', "Set quality", "Mark pain, technique issues or interruptions when they occur. Those sets are excluded from the experimental trend."],
    ['#sets-form button[type=submit]', "Save your sets", "Your actual weights, reps, notes and timing stay in your private journal."],
  ],
  workouts: [
    ['a[href="#routines"]', "Manage routines", "A routine is your training plan. Choose or build one to organize the workouts you want to follow."],
    [".resume-banner", "Resume workout", "Return to your unfinished workout whenever you need to."],
    [".workout-selection-grid .preview-toggle", "Preview workout", "See the exercises in a workout before starting it."],
    ["[data-start]", "Start a workout", "Select a workout to begin logging your training. You can adjust exercises during the session."],
    [".other-workouts > summary", "Other workouts", "Browse workout templates outside your active routine."],
  ],
  session: [
    [".block-log-link, .exercise-choices a", "Log an exercise", "Tap an exercise name to enter your sets, see past performance and get AI guidance."],
    ["[data-alternate]:not(:disabled)", "Swap an exercise", "Choose an alternative when equipment is unavailable or you prefer a different movement."],
    ["[data-skip]:not(:disabled)", "Skip an exercise", "Mark an exercise as skipped for this workout."],
    ["[data-block-move]:not(:disabled)", "Change exercise order", "Use the arrows to move exercises up or down in this session."],
    ["#session-add-exercise", "Add an exercise", "Add an extra movement to your current workout."],
    ["#end-workout", "Complete workout", "Once you've saved your sets, complete the workout to record it in your training history."],
    ["#cancel-workout", "Cancel workout", "If you need to abandon a session, cancel it here. Previously saved sets stay in History."],
  ],
  hub: [
    [".exercise-guidance > summary", "AI session guidance", "Open this section for suggested weights, reps and sets based on your training history. You can adjust the suggestions."],
    [".exercise-entry-charts", "Track your progress", "Review your previous performance to help choose today's weights and reps."],
    ["#set-rows input[name=weight]", "Enter your sets", "Record the weight and reps you actually performed. Faint AI defaults can be accepted or edited."],
    [".type-picker > summary", "Set type", "Choose warm-up, working or drop set so your training history has the right context."],
    [".effort-track legend", "Rate your effort", "Choose how challenging the set felt. This helps you track intensity over time."],
    ["#add-set", "Add set", "Add another row for each set you perform."],
    ["#sets-form button[type=submit]", "Save sets", "Save your results to your journal before completing the workout."],
    ["#discard", "Discard changes", "Remove unsaved edits to this exercise."],
    [".entry-back", "Back to workout", "Return to your exercise list and choose your next movement."],
  ],
};

const storageKey = (owner) => "traction-tutorials:" + owner;
const seenInMemory = new Map();
function completed(owner) {
  if (!seenInMemory.has(owner)) {
    let saved = [];
    try {
      const value = JSON.parse(localStorage.getItem(storageKey(owner)) || "[]");
      if (Array.isArray(value)) saved = value;
    } catch {}
    seenInMemory.set(owner, new Set(saved));
  }
  return seenInMemory.get(owner);
}
export function resetTutorials(owner) {
  completed(owner).clear();
  try { localStorage.removeItem(storageKey(owner)); } catch {}
}

export function createTutorial(main) {
  const shell = document.querySelector(".app-shell");
  if (!document.addEventListener || !shell) return { update() {} };
  let active = null;
  let frame = 0;
  let overlay = null;
  let previousFocus = null;

  function close(remember = false) {
    cancelAnimationFrame(frame);
    if (remember && active) {
      const seen = completed(active.owner);
      seen.add(active.page);
      try { localStorage.setItem(storageKey(active.owner), JSON.stringify([...seen])); } catch {}
    }
    if (overlay) {
      overlay.remove();
      shell.inert = false;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
      else main.focus({ preventScroll: true });
    }
    overlay = null;
    active = null;
  }

  function position() {
    if (!overlay || !active) return;
    const rect = active.steps[active.index].target.getBoundingClientRect();
    const spot = overlay.querySelector(".tutorial-spot");
    const card = overlay.querySelector(".tutorial-card");
    Object.assign(spot.style, {
      left: Math.max(0, rect.left - 5) + "px",
      top: Math.max(0, rect.top - 5) + "px",
      width: Math.max(0, Math.min(innerWidth, rect.right + 5) - Math.max(0, rect.left - 5)) + "px",
      height: Math.max(0, Math.min(innerHeight, rect.bottom + 5) - Math.max(0, rect.top - 5)) + "px",
    });
    const below = rect.bottom + 18;
    const above = rect.top - card.offsetHeight - 18;
    card.style.top = Math.max(12, below + card.offsetHeight <= innerHeight - 12 ? below : above >= 12 ? above : innerHeight - card.offsetHeight - 12) + "px";
    card.style.left = Math.max(12, Math.min(innerWidth - card.offsetWidth - 12, rect.left + rect.width / 2 - card.offsetWidth / 2)) + "px";
  }

  function show() {
    const { target, title, description } = active.steps[active.index];
    if (!overlay) {
      previousFocus = document.activeElement;
      overlay = document.createElement("div");
      overlay.className = "tutorial-overlay";
      overlay.innerHTML = '<div class="tutorial-spot"></div><section class="tutorial-card" role="dialog" aria-modal="true" aria-labelledby="tutorial-title" aria-describedby="tutorial-description"><p class="tutorial-count"></p><h2 id="tutorial-title"></h2><p id="tutorial-description"></p><div class="tutorial-actions"><button class="quiet" data-skip-tour>Skip tutorial</button><button class="secondary" data-back-tour>Back</button><button class="primary" data-next-tour>Next</button></div></section>';
      document.body.append(overlay);
      shell.inert = true;
      overlay.querySelector("[data-skip-tour]").onclick = () => close(true);
      overlay.querySelector("[data-back-tour]").onclick = () => { active.index--; show(); };
      overlay.querySelector("[data-next-tour]").onclick = () => {
        if (active.index === active.steps.length - 1) close(true);
        else { active.index++; show(); }
      };
      overlay.addEventListener("keydown", (event) => {
        if (event.key === "Escape") close(true);
        if (event.key === "Tab") {
          const buttons = [...overlay.querySelectorAll("button:not(:disabled)")];
          const index = buttons.indexOf(document.activeElement);
          event.preventDefault();
          buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
        }
      });
    }
    overlay.querySelector(".tutorial-count").textContent = "Step " + (active.index + 1) + " of " + active.steps.length;
    overlay.querySelector("#tutorial-title").textContent = title;
    overlay.querySelector("#tutorial-description").textContent = description;
    overlay.querySelector("[data-back-tour]").disabled = active.index === 0;
    const next = overlay.querySelector("[data-next-tour]");
    next.textContent = active.index === active.steps.length - 1 ? "Done" : "Next";
    target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    position();
    next.focus({ preventScroll: true });
  }

  window.addEventListener("resize", position);
  document.addEventListener("scroll", position, true);
  return {
    update(page, route, owner) {
      const old = active?.route === route && active.owner === owner ? active.steps[active.index].title : null;
      close();
      if (!tours[page] || completed(owner).has(page)) return;
      frame = requestAnimationFrame(() => {
        if (document.querySelector("#modal").open) return;
        const steps = tours[page].flatMap(([selector, title, description]) => {
          const target = [...main.querySelectorAll(selector)].find(node => node.getClientRects().length && !node.disabled);
          return target ? [{ target, title, description }] : [];
        });
        if (!steps.length) return;
        active = { page, route, owner, steps, index: Math.max(0, steps.findIndex(step => step.title === old)) };
        show();
      });
    },
  };
}
