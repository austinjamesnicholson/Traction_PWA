import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export async function stampRelease(directory, commit) {
  if (!/^[0-9a-f]{40}$/i.test(commit || "")) throw Error("Expected a full Git commit SHA.");
  const workerPath = resolve(directory, "sw.js");
  const source = await readFile(workerPath, "utf8");
  const marker = "const BUILD_COMMIT = null;";
  if (!source.includes(marker)) throw Error("Service worker release marker unavailable.");
  const versionPath = resolve(directory, "js/app-version.js");
  await writeFile(versionPath,
    `export const APP_VERSION = "${commit.slice(0, 7)}";\nexport const APP_COMMIT = "${commit}";\n`);
  await writeFile(workerPath, source.replace(marker, `const BUILD_COMMIT = "${commit}";`));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  await stampRelease(process.argv[2] || "dist", process.env.GITHUB_SHA);
