import assert from "node:assert/strict";
import test from "node:test";
import { homeStories, loadCounts, type Story } from "../src/lib/featured";
import { trackReading } from "../src/lib/reading-view";
import { refreshHome } from "../src/lib/home-stories";

const now = Date.parse("2026-12-27T00:00:00Z");
const stories = Array.from({ length: 6 }, (_, i): Story => ({
  path: "/zh-CN/blog/post-" + i,
  date: new Date(now - i * 86400000 * 90).toISOString(),
  displayDate: String(i),
  title: "Story " + i,
  summary: "Story summary " + i,
  journal: i % 2 === 0,
}));

test("no activity gives newest posts, then views and discussion can elevate older ones", () => {
  const { selected } = homeStories(stories, {}, now);
  assert.deepEqual(selected, stories.slice(0, 3));
  const picks = homeStories(
    stories,
    {
      [stories[4].path]: { views: 42, comments: 0 },
      [stories[5].path]: { views: 0, comments: 4 },
    },
    now,
  );
  assert.deepEqual(picks.selected, [stories[4], stories[0], stories[5]]);
  assert.deepEqual(picks.journal, [stories[2]]);
  assert.deepEqual(homeStories([], {}, now), { selected: [], journal: [] });
});

test("Waline uses comma-separated view paths and repeated comment URLs in bounded batches", async (t) => {
  const entries = Array.from({ length: 21 }, (_, i) => ({
    ...stories[0],
    path: "/en/blog/" + i,
  }));
  const fetcher = t.mock.method(globalThis, "fetch", async (url: URL) => {
    assert.equal(url.searchParams.get("lang"), "en");
    const views = url.pathname === "/api/article";
    const paths = views
      ? url.searchParams.get("path")!.split(",")
      : url.searchParams.getAll("url");
    assert.ok(paths.length <= 20);
    const values = paths.map((path) => Number(path.split("/").at(-1)));
    return Response.json({
      errno: 0,
      data: views ? values.map((time) => ({ time })) : values,
    });
  });
  const counts = await loadCounts(entries, "en");
  assert.equal(fetcher.mock.callCount(), 4);
  entries.forEach((entry, i) =>
    assert.deepEqual(counts[entry.path], { views: i, comments: i }),
  );
});

test("invalid, incomplete or unavailable counters never replace the static ranking", async (t) => {
  for (const data of [[0], [-1], [{ time: 1 }], null]) {
    const mock = t.mock.method(globalThis, "fetch", async () =>
      Response.json({ errno: 0, data }),
    );
    await assert.rejects(loadCounts(stories, "en"));
    mock.mock.restore();
  }
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Offline");
  });
  await assert.rejects(loadCounts(stories, "en"), /Offline/);
});

test("the home page keeps the static picks when a counter times out", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: URL, options: RequestInit) => {
      const signal = options.signal!;
      return new Promise<Response>((_resolve, reject) => {
        const timer = setTimeout(() => reject(Error("Missed abort")), 250);
        signal.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(signal.reason);
        });
      });
    },
  );
  await assert.rejects(loadCounts(stories, "zh-CN", 10), {
    name: "TimeoutError",
  });
});

function globals(
  t: import("node:test").TestContext,
  values: Record<string, unknown>,
) {
  for (const [name, value] of Object.entries(values)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, name, old);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
}

test("one visible reading after 8 seconds, no hidden, preview or rapid duplicate views", async (t) => {
  let pending: (() => Promise<void>) | undefined;
  const doc = Object.assign(new EventTarget(), {
    visibilityState: "visible",
    documentElement: { lang: "zh-CN" },
  });
  const storage = new Map<string, string>();
  const location = { hostname: "localhost" };
  globals(t, {
    location,
    document: doc,
    window: {
      setTimeout(callback: () => Promise<void>, ms: number) {
        assert.equal(ms, 8000);
        pending = callback;
        return 1;
      },
      clearTimeout() {
        pending = undefined;
      },
    },
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
  });
  const fetcher = t.mock.method(
    globalThis,
    "fetch",
    async (url: URL, opts: RequestInit) => {
      assert.equal(url.pathname, "/api/article");
      assert.deepEqual(JSON.parse(String(opts.body)), {
        path: stories[0].path,
        type: "time",
        action: "inc",
      });
      assert.equal(opts.credentials, "omit");
      return Response.json({ errno: 0 });
    },
  );
  trackReading(stories[0].path);
  assert.equal(pending, undefined);
  location.hostname = "zoranzhou.com";
  trackReading(stories[0].path);
  doc.visibilityState = "hidden";
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(pending, undefined);
  doc.visibilityState = "visible";
  doc.dispatchEvent(new Event("visibilitychange"));
  await (pending as unknown as () => Promise<void>)();
  pending = undefined;
  trackReading(stories[0].path);
  assert.equal(pending, undefined);
  assert.equal(fetcher.mock.callCount(), 1);
});

test("a change in live readership updates the lead and removes it from Little moments", async (t) => {
  function card(story: Story, lead = false) {
    const link = {
      href: story.path,
      textContent: story.title,
      getAttribute: () => link.href,
    };
    const summary = { textContent: story.summary };
    return {
      link,
      summary,
      classList: { contains: () => lead },
      querySelector: (s: string) =>
        s === "a" ? link : s === "p" ? summary : {},
      append() {},
      remove() {},
    };
  }
  const grid = [card(stories[0], true), card(stories[1]), card(stories[2])];
  const rows = [card(stories[4])];
  const entries = {
    matches: () => false,
    querySelectorAll: () => rows,
    querySelector: () => null,
  };
  const root = {
    dataset: { locale: "zh-CN", stories: JSON.stringify(stories) },
    matches: () => false,
    querySelectorAll: () => grid,
    getBoundingClientRect: () => ({ top: 90 }),
  };
  const cache = new Map<string, string>();
  globals(t, {
    sessionStorage: {
      getItem: (key: string) => cache.get(key) ?? null,
      setItem: (key: string, value: string) => cache.set(key, value),
    },
    document: {
      querySelector: (s: string) =>
        s.startsWith("#on-the-road") ? entries : null,
    },
  });
  const requests = t.mock.method(globalThis, "fetch", async (url: URL) =>
    Response.json({
      errno: 0,
      data: stories.map((_, i) =>
        url.pathname === "/api/article" ? { time: i === 4 ? 120 : 0 } : 0,
      ),
    }),
  );
  await refreshHome(root as unknown as HTMLElement);
  assert.equal(grid[0].link.href, stories[4].path);
  assert.equal(grid[0].summary.textContent, stories[4].summary);
  assert.equal(rows[0].link.href, stories[2].path);
  await refreshHome(root as unknown as HTMLElement);
  assert.equal(
    requests.mock.callCount(),
    2,
    "Reuse recent counts in the same tab",
  );
});
