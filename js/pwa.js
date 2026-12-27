import { notify, modal } from "./ui.js";
let offeredWorker = null;
export async function activateUpdate(registration) {
  if (document.querySelector("#modal")?.open &&
      document.querySelector("#modal-title")?.textContent === "Update Traction?") return;
  if (!registration.waiting) return;
  offeredWorker = registration.waiting;
  modal(
    "Update Traction?",
    "<p>Your workout data and saved drafts will stay on this device. The app will reload to use the new version.</p>",
    () => {
      if (!registration.waiting) {
        notify("The update is no longer waiting. Check again.");
        return;
      }
      registration.waiting.postMessage({ type: "SKIP_WAITING" });
    },
    "Update and reload",
  );
}

export async function checkForAppUpdate(registration, onStatus = () => {}) {
  onStatus("Checking for a new app version...");
  await registration.update();
  const worker = registration.installing;
  if (!worker) return Boolean(registration.waiting);
  onStatus("Downloading update. Keep Traction open...");
  await new Promise((resolve, reject) => {
    const finish = (error) => {
      clearTimeout(timeout);
      worker.removeEventListener("statechange", changed);
      error ? reject(error) : resolve();
    };
    const changed = () => {
      if (worker.state === "redundant") finish(Error("The update could not be installed. Check again online."));
      else if (["installed", "activated"].includes(worker.state)) finish();
    };
    const timeout = setTimeout(() => finish(Error("The update is still downloading. Check again shortly.")), 60000);
    worker.addEventListener("statechange", changed);
    changed();
  });
  return Boolean(registration.waiting);
}

export function setupPWA() {
  let prompt = null;
  const install = document.querySelector("#install");
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    prompt = event;
    install.hidden = false;
  });
  install.onclick = async () => {
    if (prompt) {
      await prompt.prompt();
      await prompt.userChoice;
      prompt = null;
      install.hidden = true;
    }
  };
  window.addEventListener("appinstalled", () => {
    install.hidden = true;
    notify("Traction installed.");
  });
  const connected = () => {
    document.querySelector("#connection").textContent = navigator.onLine
      ? "Ready to train"
      : "Offline · ready to train";
  };
  window.addEventListener("online", connected);
  window.addEventListener("offline", connected);
  connected();
  if ("serviceWorker" in navigator) {
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!refreshing) {
        refreshing = true;
        location.reload();
      }
    });
    navigator.serviceWorker
      .register("./sw.js", { updateViaCache: "none" })
      .then((registration) => {
        const offer = () => {
          const waiting = registration.waiting;
          if (navigator.serviceWorker.controller && waiting && !registration.installing && waiting !== offeredWorker &&
              !document.querySelector("#modal")?.open) {
            activateUpdate(registration);
          }
        };
        const observeInstallation = () => {
          const worker = registration.installing;
          worker?.addEventListener("statechange", () => {
            if (worker.state === "installed") offer();
          });
          offer();
        };
        const check = () => {
          if (navigator.onLine !== false) registration.update().then(offer).catch(() => {});
        };
        observeInstallation();
        registration.addEventListener("updatefound", observeInstallation);
        document.querySelector("#modal")?.addEventListener?.("close", offer);
        document.addEventListener?.("visibilitychange", () => {
          if (!document.hidden) check();
        });
        window.addEventListener("online", check);
      })
      .catch(() => notify("Offline setup failed. Reopen online to try again."));
  }
}
