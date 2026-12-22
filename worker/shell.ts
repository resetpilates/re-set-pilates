// Pages and files. The app is a single page: every page address (/he/schedule, /en/pricing…) is answered with
// index.html and the app's router does the rest. A path that names a *file* is different: it is that file or a 404.
// It used to fall back to index.html too, so a stylesheet or script from an older build came back as HTML with
// status 200; browsers dropped it silently (unstyled page) and the service worker kept the HTML as the stylesheet.

type Assets = { fetch(req: Request): Promise<Response> };

/** True for anything that should be a file: the file folders, or a last segment with an extension. */
export const isFilePath = (pathname: string): boolean =>
  /^\/(app|assets|media|icons)\//.test(pathname) || /\.[A-Za-z0-9]{1,10}$/.test(pathname.split("/").pop() ?? "");

const notFound = () =>
  new Response("Not found", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });

export async function pageOrFile(req: Request, assets: Assets, url: URL): Promise<Response> {
  if (!isFilePath(url.pathname)) return assets.fetch(new Request(new URL("/", url), req));
  const res = await assets.fetch(req);
  if (res.status === 404) return notFound();
  // Belt and braces: HTML is never the right answer for a .css / .js / image address.
  const html = res.headers.get("content-type")?.includes("text/html");
  if (html && res.status === 200 && !/\.html?$/i.test(url.pathname)) return notFound();
  return res;
}
