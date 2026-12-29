import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stampRelease } from "../scripts/stamp-release.mjs";
import { checkForAppUpdate } from "../js/pwa.js";
import { dashboard } from "../js/views/dashboard.js";
import { freshState } from "../js/store.js";

test("release artifact stamps the checked-out commit into the version file and worker", async () => {
  const directory = await mkdtemp(join(tmpdir(), "traction-release-"));
  const js = join(directory, "js");
  const worker = join(directory, "sw.js");
  const version = join(js, "app-version.js");
  try {
    await mkdir(js);
    await writeFile(worker, await readFile(new URL("../sw.js", import.meta.url)));
    const commit = "1234567890abcdef1234567890abcdef12345678";
    await assert.rejects(stampRelease(directory, "bad"), /full Git commit SHA/);
    await stampRelease(directory, commit);
    assert.match(await readFile(version, "utf8"), /APP_VERSION = "1234567"/);
    assert.ok((await readFile(version, "utf8")).includes(commit));
    assert.ok((await readFile(worker, "utf8")).includes(`BUILD_COMMIT = "${commit}"`));
  } finally {
    await unlink(version).catch(() => {});
    await unlink(worker).catch(() => {});
    await rmdir(js).catch(() => {});
    await rmdir(directory);
  }
});

test("Home exposes muscle analytics even for an empty journal and shows version at the bottom", () => {
  const html = dashboard({ store: { state: freshState() }, exercises: [] });
  assert.ok(html.includes('href="#muscles"'));
  assert.ok(html.indexOf('href="#muscles"') < html.indexOf("Your week at a glance"));
  assert.match(html, /class="home-version muted"[^>]*>Version local<\/p>$/);
});
test("Home shows the workout muscle heatmap instead of volume bars", () => {
  const state=freshState();
  const exercise={id:"press",name:"Press",majorMuscle:"Pecs",minorMuscle:"Triceps"};
  state.sets.push({exerciseID:exercise.id,exerciseName:exercise.name,weight:100,reps:10,timestamp:new Date().toISOString()});
  const html=dashboard({store:{state},exercises:[exercise]});
  assert.match(html,/class="workout-muscle-map"/);
  assert.match(html,/data-muscle="pecs"[^>]*--heat:100%/);
  assert.match(html,/data-muscle="pecs"[^>]*data-primary="1" data-secondary="0"/);
  assert.match(html,/data-muscle="triceps"[^>]*data-primary="0" data-secondary="1"/);
  assert.match(html,/data-muscle="quads"[^>]*data-primary="0" data-secondary="0"/);
  assert.match(html,/role="tooltip" hidden/);
  assert.doesNotMatch(html,/class="volume-bar"|class="muscle-totals"/);
});

test("manual update check waits for the latest installation over an older waiting worker", async () => {
  const worker = new EventTarget();
  worker.state = "installing";
  const older = {};
  const statuses = [];
  const registration = {
    waiting: older, installing: null,
    async update() {
      this.installing = worker;
      setTimeout(() => {
        this.waiting = worker;
        this.installing = null;
        worker.state = "installed";
        worker.dispatchEvent(new Event("statechange"));
      }, 5);
    },
  };
  assert.equal(await checkForAppUpdate(registration, message => statuses.push(message)), true);
  assert.equal(registration.waiting, worker);
  assert.ok(statuses.some(message => message.includes("Downloading")));
});

test("manual update check reports installation failure and no pending update accurately", async () => {
  assert.equal(await checkForAppUpdate({ waiting: null, installing: null, update: async () => {} }), false);
  const worker = new EventTarget();
  worker.state = "redundant";
  await assert.rejects(checkForAppUpdate({ waiting: null, installing: worker, update: async () => {} }),
    /could not be installed/);
});
