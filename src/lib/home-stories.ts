import type { Locale } from "../i18n/utils";
import { homeStories, loadCounts, type Story } from "./featured";

const freshness = 30 * 60 * 1000;

async function latest(stories: Story[], locale: Locale) {
  const key = "featured:" + locale;
  const paths = stories.map((story) => story.path).join("\n");
  try {
    const cached = JSON.parse(sessionStorage.getItem(key) || "null");
    if (cached?.paths === paths && Date.now() - cached.saved < freshness) {
      return homeStories(stories, cached.counts);
    }
  } catch {
    // Storage can be unavailable in private browsers.
  }
  const counts = await loadCounts(stories, locale);
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ saved: Date.now(), paths, counts }),
    );
  } catch {
    // Ranking does not depend on the cache.
  }
  return homeStories(stories, counts);
}

function updateEntry(element: HTMLElement, story: Story) {
  const link = element.querySelector("a")!;
  if (link.getAttribute("href") === story.path) return;
  link.href = story.path;
  link.textContent = story.title;
  const time = element.querySelector("time")!;
  time.dateTime = story.date;
  time.textContent = story.displayDate;
  if (element.classList.contains("selected-story--lead")) {
    const summary = element.querySelector("p") ?? document.createElement("p");
    summary.textContent = story.summary;
    if (story.summary) element.append(summary);
    else summary.remove();
  }
}

export async function refreshHome(root: HTMLElement) {
  const stories: Story[] = JSON.parse(root.dataset.stories!);
  const { selected } = await latest(stories, root.dataset.locale as Locale);
  const grid = root.querySelectorAll<HTMLElement>(".selected-story");
  // Never move a link under a reader's pointer or keyboard focus.
  if (
    selected.length !== grid.length ||
    root.matches(":focus-within") ||
    root.querySelector(".selected-story:hover") ||
    root.getBoundingClientRect().top < 0
  )
    return;
  grid.forEach((element, i) => updateEntry(element, selected[i]));
}
