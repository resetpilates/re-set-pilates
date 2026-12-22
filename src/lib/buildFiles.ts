// Which built files (/app/index-xxxx.js, .css…) the site keeps from earlier builds. Publishing replaces every file
// on the server at once, so without this a page opened just before a publish asks for names that no longer exist.
// scripts/keep-old-build.ts runs after each build: it copies the previous builds' files from the live site into the
// new build and writes this list to /build-files.json for the next build to read.

export type Build = { at: string; files: string[] };
export type BuildFiles = { builds: Build[] };

/** How many builds stay available (the new one included) and for how long. */
export const KEEP_BUILDS = 5;
export const KEEP_DAYS = 30;

/** Only built code, directly inside /app (or /assets, where builds lived until 22 Dec 2026). Nothing else is ever fetched or written. */
export const isBuildFile = (f: unknown): f is string => typeof f === "string" && /^\/(app|assets)\/[A-Za-z0-9_-][A-Za-z0-9._-]*\.(js|css)$/.test(f);

/** The built files a page asks for, read from its HTML (used once, for a live site that has no list yet). */
export const filesFromHtml = (html: string): string[] => [
  ...new Set([...html.matchAll(/(?:src|href)="(\/(?:app|assets)\/[^"]+)"/g)].map((m) => m[1]).filter(isBuildFile)),
];

/** The new list, newest first: this build, then the earlier builds still worth keeping. `previous` is untrusted JSON. */
export function mergeBuilds(current: string[], previous: unknown, now: Date): Build[] {
  const mine = current.filter(isBuildFile).sort();
  const earlier = Array.isArray((previous as BuildFiles | null)?.builds) ? (previous as BuildFiles).builds : [];
  const oldest = now.getTime() - KEEP_DAYS * 86_400_000;
  const kept: Build[] = [];
  for (const b of earlier) {
    const at = Date.parse(String(b?.at));
    if (!Number.isFinite(at) || at < oldest || at > now.getTime() || !Array.isArray(b.files)) continue;
    const files = b.files.filter(isBuildFile).filter((f) => !mine.includes(f));
    if (files.length) kept.push({ at: new Date(at).toISOString(), files });
  }
  kept.sort((a, b) => b.at.localeCompare(a.at));
  return [{ at: now.toISOString(), files: mine }, ...kept.slice(0, KEEP_BUILDS - 1)];
}
