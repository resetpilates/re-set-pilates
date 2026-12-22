import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { loadTagManager } from "./lib/analytics";
import { captureAttribution, flushOutbox } from "./lib/relay";
import "./styles/global.css";

loadTagManager();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Remember which campaign link brought the visitor, and resend any form saved while offline.
captureAttribution();
addEventListener("load", () => void flushOutbox());
addEventListener("online", () => void flushOutbox());

// A page that is still open from before a new version went out can ask for build files that no longer exist:
// a screen that fails to load, or the page showing with no styling. Reload once onto the new version
// (at most once every 30 seconds, so a real outage never becomes a reload loop).
const reloadOnce = () => {
  try {
    const last = Number(sessionStorage.getItem("reloadedForBuild") ?? 0);
    if (Date.now() - last < 30_000) return;
    sessionStorage.setItem("reloadedForBuild", String(Date.now()));
  } catch {
    return; // no session storage: better a stale page than a loop
  }
  location.reload();
};
addEventListener("vite:preloadError", (e) => {
  e.preventDefault();
  reloadOnce();
});
if (import.meta.env.PROD) {
  addEventListener("load", () => {
    if (!getComputedStyle(document.documentElement).getPropertyValue("--hy-ink").trim()) reloadOnce();
  });
}

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}
