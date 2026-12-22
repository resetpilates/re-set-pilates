import { describe, expect, test } from "bun:test";
import { filesFromHtml, isBuildFile, KEEP_BUILDS, mergeBuilds } from "./buildFiles";

const now = new Date("2026-12-22T10:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();

describe("keeping earlier builds", () => {
  test("only built code inside /app or /assets counts", () => {
    for (const f of ["/app/index-OLsqxsFX.js", "/app/Studio-DMeNjmCE.css", "/assets/index-Db3irrVd.css"]) expect(isBuildFile(f)).toBe(true);
    for (const f of ["/app/../sw.js", "/app/a/b.js", "/sw.js", "/assets/real/x.webp", "/app/.js", "https://x.y/app/a.js", "/app/a.json", 7, null]) expect(isBuildFile(f)).toBe(false);
  });

  test("reads a page's built files from its HTML", () => {
    const html = `<script type="module" src="/assets/index-OLsqxsFX.js"></script><link rel="stylesheet" href="/assets/index-DDtxM_QH.css"><meta content="/assets/og-logo-v2.jpg"><link href="/icons/icon-192.png">`;
    expect(filesFromHtml(html)).toEqual(["/assets/index-OLsqxsFX.js", "/assets/index-DDtxM_QH.css"]);
  });

  test("this build first, then the earlier ones, newest first", () => {
    const builds = mergeBuilds(["/app/index-new.js", "/app/index-new.css"], { builds: [{ at: daysAgo(9), files: ["/app/index-b.js"] }, { at: daysAgo(2), files: ["/app/index-a.js", "/app/index-a.css"] }] }, now);
    expect(builds.map((b) => b.files)).toEqual([["/app/index-new.css", "/app/index-new.js"], ["/app/index-a.js", "/app/index-a.css"], ["/app/index-b.js"]]);
    expect(builds[0].at).toBe(now.toISOString());
  });

  test("drops builds that are too old, too many, or the same as this one", () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ at: daysAgo(i + 1), files: [`/app/index-${i}.js`] }));
    const builds = mergeBuilds(["/app/index-new.js"], { builds: [...many, { at: daysAgo(45), files: ["/app/index-ancient.js"] }, { at: daysAgo(1), files: ["/app/index-new.js"] }] }, now);
    expect(builds).toHaveLength(KEEP_BUILDS);
    expect(builds.flatMap((b) => b.files)).not.toContain("/app/index-ancient.js");
    expect(builds.flatMap((b) => b.files).filter((f) => f === "/app/index-new.js")).toHaveLength(1);
  });

  test("a broken or hostile list is ignored, never trusted", () => {
    for (const bad of [null, "x", { builds: "x" }, { builds: [null, { at: "nonsense", files: ["/app/a.js"] }, { at: daysAgo(1), files: ["/app/../../etc/passwd", "/sw.js"] }] }]) {
      expect(mergeBuilds(["/app/index-new.js"], bad, now)).toEqual([{ at: now.toISOString(), files: ["/app/index-new.js"] }]);
    }
  });
});
