// Self-repair for a page whose build is gone. Each build's stylesheet and code have a hash in their names
// (/app/index-xxxx.css). A page from an older or half-published build can ask for names the server no longer has;
// the page then shows with no styling, or stays blank. This small file has a fixed name and is loaded first, so it
// works even when the app's own code fails to load: it reloads the page (twice at most in five minutes) to pick up
// the current build, after clearing any copy of those files the service worker kept.
(function () {
  var KEY = "reset-recover";
  var MAX = 2;
  var WINDOW = 5 * 60 * 1000;
  var busy = false;

  function ours(url) {
    try {
      var u = new URL(url, location.href);
      return u.origin === location.origin && /^\/(app|assets)\/[^/]+\.(js|css)$/.test(u.pathname);
    } catch (e) {
      return false;
    }
  }

  function clearKept() {
    if (!("caches" in window)) return Promise.resolve();
    return caches
      .keys()
      .then(function (names) {
        return Promise.all(
          names.map(function (name) {
            return caches.open(name).then(function (c) {
              return c.keys().then(function (reqs) {
                return Promise.all(
                  reqs.map(function (r) {
                    return ours(r.url) ? c.delete(r) : false;
                  }),
                );
              });
            });
          }),
        );
      })
      .catch(function () {});
  }

  // Returns true when a reload is on its way.
  function recover() {
    if (busy) return true;
    var now = Date.now();
    var state;
    try {
      state = JSON.parse(sessionStorage.getItem(KEY) || "null");
      if (!state || now - state.t > WINDOW) state = { n: 0, t: now };
      if (state.n >= MAX) return false;
      state.n += 1;
      sessionStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      return false; // no way to count reloads: never risk a reload loop
    }
    busy = true;
    var wait = state.n === 1 ? 0 : 2500; // second try: give a publish in progress a moment to finish
    clearKept().then(function () {
      setTimeout(function () {
        location.reload();
      }, wait);
    });
    return true;
  }

  // Load errors of <link> and <script> do not bubble: listen in the capture phase.
  addEventListener(
    "error",
    function (e) {
      var el = e.target;
      if (!el || el === window || !el.tagName) return;
      var url = el.tagName === "LINK" && /stylesheet|modulepreload/i.test(el.rel || "") ? el.href : el.tagName === "SCRIPT" ? el.src : "";
      if (url && ours(url)) recover();
    },
    true,
  );
  // The stylesheet "loaded" but is not ours (an HTML page kept under its name): the palette is missing.
  addEventListener("load", function () {
    if (!document.querySelector('link[rel="stylesheet"][href^="/app/"]')) return;
    if (!getComputedStyle(document.documentElement).getPropertyValue("--hy-ink").trim()) recover();
  });
  // A part of the app loaded later (the studio hub) whose file is gone.
  addEventListener("vite:preloadError", function (e) {
    if (recover()) e.preventDefault();
  });
})();
