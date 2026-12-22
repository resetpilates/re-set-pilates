import { describe, expect, test } from "bun:test";
import { isFilePath, pageOrFile } from "./shell";

const HTML = { "content-type": "text/html; charset=utf-8" };
/** Stands in for the files binding: knows "/" and one stylesheet; `spa` copies the old "unknown path = index.html" setting. */
const assets = (spa = false) => ({
  seen: [] as string[],
  async fetch(req: Request) {
    const p = new URL(req.url).pathname;
    this.seen.push(p);
    if (p === "/") return new Response("<html>app</html>", { headers: HTML });
    if (p === "/app/index-abc.css") return new Response("body{}", { headers: { "content-type": "text/css" } });
    return spa ? new Response("<html>app</html>", { headers: HTML }) : new Response(null, { status: 404 });
  },
});
const get = (path: string, a = assets()) => pageOrFile(new Request(`https://resetpilates.org${path}`), a, new URL(`https://resetpilates.org${path}`));

describe("pages and files", () => {
  test("tells pages from files", () => {
    for (const p of ["/", "/he", "/he/", "/en/schedule", "/he/services/reformer", "/en/receipt/R-12"]) expect(isFilePath(p)).toBe(false);
    for (const p of ["/app/index-abc.css", "/assets/index-Db3irrVd.css", "/assets/real/x", "/media/a.mp4", "/icons/i.png", "/nope.js", "/he/x.css"]) expect(isFilePath(p)).toBe(true);
  });

  test("a page address gets the app", async () => {
    const a = assets();
    const res = await get("/he/schedule", a);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("app");
    expect(a.seen).toEqual(["/"]);
  });

  test("a file that exists is served as it is", async () => {
    const res = await get("/app/index-abc.css");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/css");
  });

  test("a stylesheet or script from another build is a 404, not the app's HTML", async () => {
    for (const p of ["/assets/index-Db3irrVd.css", "/app/index-old.js", "/app/Studio-old.css", "/nope.js"]) {
      const res = await get(p);
      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).not.toContain("html");
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
  });

  test("still a 404 if the files binding itself falls back to index.html", async () => {
    expect((await get("/app/index-old.css", assets(true))).status).toBe(404);
  });
});
