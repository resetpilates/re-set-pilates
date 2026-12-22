// A file that is not there must answer 404, never the app's page: `bun test worker/`.
import { expect, test } from "bun:test";
import worker from "./index";
import { missingFile } from "./preview";

const page = () => new Response("<!doctype html><html><head></head><body></body></html>", { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=86400" } });
const css = () => new Response("body{}", { headers: { "content-type": "text/css" } });
const at = (path: string) => new URL(`https://resetpilates.org${path}`);

test("an old build's stylesheet or script answers 404 and is never stored", async () => {
  for (const path of ["/assets/index-Db3irrVd.css", "/assets/index-OLD.js", "/assets/Studio-abc.js", "/media/real/gone.mp4", "/icons/gone.png", "/gone.webp"]) {
    const res = missingFile(page(), at(path));
    expect(res?.status).toBe(404);
    expect(res?.headers.get("cache-control")).toBe("no-store");
    expect(res?.headers.get("content-type")).toContain("text/plain");
  }
});

test("real files and real pages pass through", () => {
  expect(missingFile(css(), at("/assets/index-DDtxM_QH.css"))).toBeNull();
  expect(missingFile(new Response(null, { status: 404 }), at("/assets/index-Db3irrVd.css"))?.status).toBe(404);
  for (const path of ["/", "/he", "/en/pricing", "/he/class/reformer_2026-12-22_1800", "/en/receipt/R-2026.12", "/en/checkout/m3x"]) {
    expect(missingFile(page(), at(path))).toBeNull();
  }
});

test("the Worker answers 404 for a missing file and still serves pages", async () => {
  // Like Cloudflare with "not_found_handling": "none": only "/" has a file behind it here.
  const env = { ASSETS: { fetch: async (r: Request) => (new URL(r.url).pathname === "/" ? page() : new Response(null, { status: 404 })) } } as never;
  const ctx = { waitUntil() {} } as never;
  const gone = await worker.fetch!(new Request("https://resetpilates.org/assets/index-Db3irrVd.css") as never, env, ctx);
  expect(gone.status).toBe(404);
  const home = await worker.fetch!(new Request("https://resetpilates.org/en/pricing") as never, env, ctx);
  expect(home.status).toBe(200);
  expect(await home.text()).toContain("og:title");
});
