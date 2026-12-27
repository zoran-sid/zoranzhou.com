import { commentServer } from "./comment-config";

const interval = 30 * 60 * 1000;

export function trackReading(path: string) {
  if (location.hostname !== "zoranzhou.com") return;
  const key = "reading:" + path;
  const recent = () => {
    try {
      return Date.now() - Number(localStorage.getItem(key)) < interval;
    } catch {
      return false;
    }
  };
  if (recent()) return;
  let timer: number;
  const schedule = () => {
    window.clearTimeout(timer);
    if (document.visibilityState !== "visible") return;
    timer = window.setTimeout(async () => {
      document.removeEventListener("visibilitychange", schedule);
      if (recent() || document.visibilityState !== "visible") return;
      try {
        const url = new URL("/api/article", commentServer);
        url.searchParams.set("lang", document.documentElement.lang);
        const response = await fetch(url, {
          method: "POST",
          credentials: "omit",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path, type: "time", action: "inc" }),
        });
        if (response.ok && (await response.json()).errno === 0) {
          localStorage.setItem(key, String(Date.now()));
        }
      } catch {
        // Reading stays available when storage or Waline is unavailable.
      }
    }, 8000);
  };
  document.addEventListener("visibilitychange", schedule);
  schedule();
}
