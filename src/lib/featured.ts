import type { Locale } from "../i18n/utils";
import { commentServer } from "./comment-config";

export interface Story {
  path: string;
  date: string;
  displayDate: string;
  title: string;
  summary: string;
  journal: boolean;
}

type Counts = Record<string, { views: number; comments: number }>;

export function homeStories(
  stories: Story[],
  counts: Counts,
  now = Date.now(),
) {
  // Diminishing returns keep a single heavily discussed post from dominating.
  const ranked = stories.map((story) => {
    const { views, comments } = counts[story.path] ?? { views: 0, comments: 0 };
    const age = Math.max(0, (now - Date.parse(story.date)) / 86400000);
    const engagement = Math.log1p(views) + 0.65 * Math.log1p(comments);
    const score =
      engagement / (1 + age / 365) ** 0.35 + 1.35 * 2 ** (-age / 45);
    return { story, score };
  });
  ranked.sort(
    (a, b) => b.score - a.score || b.story.date.localeCompare(a.story.date),
  );
  const selected = ranked.slice(0, 3).map(({ story }) => story);
  // The source list is newest first. Avoid repeating a feature further down.
  const journal = stories
    .filter((story) => story.journal && !selected.includes(story))
    .slice(0, 2);
  return { selected, journal };
}

async function counters(url: URL, size: number, signal: AbortSignal) {
  const response = await fetch(url, { signal, credentials: "omit" });
  if (!response.ok) throw new Error("Waline unavailable");
  const { data, errno } = await response.json();
  if (errno || !Array.isArray(data) || data.length !== size) {
    throw new Error("Incomplete Waline counters");
  }
  return data.map((item) => {
    const count = url.pathname === "/api/article" ? item?.time : item;
    if (!Number.isSafeInteger(count) || count < 0)
      throw new Error("Invalid counter");
    return count as number;
  });
}

export async function loadCounts(
  stories: Story[],
  locale: Locale,
  timeout = 3000,
): Promise<Counts> {
  const signal = AbortSignal.timeout(timeout);
  const counts: Counts = {};
  // Bound query lengths as the archive grows. Never rank a partial batch.
  for (let i = 0; i < stories.length; i += 20) {
    const paths = stories.slice(i, i + 20).map((story) => story.path);
    const views = new URL("/api/article", commentServer);
    views.searchParams.set("type", "time");
    views.searchParams.set("path", paths.join(","));
    const comments = new URL("/api/comment", commentServer);
    comments.searchParams.set("type", "count");
    // This Waline deployment expects repeated url keys for comment counts.
    paths.forEach((path) => comments.searchParams.append("url", path));
    for (const url of [views, comments]) url.searchParams.set("lang", locale);
    const [v, c] = await Promise.all([
      counters(views, paths.length, signal),
      counters(comments, paths.length, signal),
    ]);
    paths.forEach((path, index) => {
      counts[path] = { views: v[index], comments: c[index] };
    });
  }
  return counts;
}
