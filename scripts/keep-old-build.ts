// Runs at the end of `bun run build`. Keeps the previous builds' code available after a publish (src/lib/buildFiles.ts):
// reads /build-files.json from the live site, copies those builds' files into dist when the new build doesn't have them,
// and writes dist/build-files.json for the next build. A visitor whose page came from the previous build still gets its
// stylesheet and code. Never fails the build: with no network the new build simply goes out by itself.
// KEEP_OLD_BUILD=0 switches it off; SITE_ORIGIN points it at another address.
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { siteConfig } from "../src/config/site";
import { filesFromHtml, mergeBuilds, type BuildFiles } from "../src/lib/buildFiles";

const DIST = join(import.meta.dir, "..", "dist");
const ORIGIN = (process.env.SITE_ORIGIN || siteConfig.siteUrl).replace(/\/$/, "");
const TYPE: Record<string, string> = { js: "javascript", css: "css" };

const get = (path: string) => fetch(ORIGIN + path, { signal: AbortSignal.timeout(15_000), redirect: "error" });

/** The live site's list; before it has one, the files its home page asks for. */
async function previous(): Promise<unknown> {
  const res = await get("/build-files.json");
  if (res.ok && res.headers.get("content-type")?.includes("json")) return res.json();
  const home = await get("/");
  if (!home.ok) return null;
  return { builds: [{ at: new Date(Date.now() - 60_000).toISOString(), files: filesFromHtml(await home.text()) }] } satisfies BuildFiles;
}

/** Copies one file from the live site into dist. Only a real stylesheet or script is kept (never the app's HTML or an error page). */
async function copy(file: string): Promise<boolean> {
  const to = join(DIST, file);
  if (existsSync(to)) return true;
  try {
    const res = await get(file);
    if (res.status !== 200 || !res.headers.get("content-type")?.includes(TYPE[file.split(".").pop()!])) return false;
    writeFileSync(to, new Uint8Array(await res.arrayBuffer()));
    return true;
  } catch {
    return false;
  }
}

const current = readdirSync(join(DIST, "app")).map((f) => `/app/${f}`);
let builds = mergeBuilds(current, null, new Date());
if (process.env.KEEP_OLD_BUILD !== "0") {
  try {
    const merged = mergeBuilds(current, await previous(), new Date());
    let copied = 0;
    for (const b of merged.slice(1)) {
      const ok = await Promise.all(b.files.map(copy));
      b.files = b.files.filter((_, i) => ok[i]);
      copied += b.files.length;
    }
    builds = merged.filter((b, i) => i === 0 || b.files.length);
    console.log(`keep-old-build: ${builds.length - 1} earlier build(s), ${copied} file(s) kept from ${ORIGIN}`);
  } catch (e) {
    console.warn(`keep-old-build: could not reach ${ORIGIN} (${e instanceof Error ? e.message : e}); publishing this build alone`);
  }
}
writeFileSync(join(DIST, "build-files.json"), JSON.stringify({ builds } satisfies BuildFiles, null, 1));
