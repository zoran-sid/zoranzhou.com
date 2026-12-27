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
  const { selected, journal } = await latest(
    stories,
    root.dataset.locale as Locale,
  );
  const grid = root.querySelectorAll<HTMLElement>(".selected-story");
  const entries = document.querySelector<HTMLElement>(
    "#on-the-road .field-journal__entries",
  );
  if (!entries || selected.length !== grid.length) return;
  // Never move a link under a reader's pointer or keyboard focus.
  if (
    root.matches(":focus-within") ||
    entries.matches(":focus-within") ||
    document.querySelector(
      ".selected-story:hover, .field-journal__entry:hover",
    ) ||
    root.getBoundingClientRect().top < 0
  )
    return;

  const rows = [
    ...entries.querySelectorAll<HTMLElement>(".field-journal__entry"),
  ];
  if (journal.length && !rows.length) return;
  grid.forEach((element, i) => updateEntry(element, selected[i]));
  while (rows.length < journal.length) {
    const row = rows[0].cloneNode(true) as HTMLElement;
    rows.at(-1)!.after(row);
    rows.push(row);
  }
  rows.forEach((row, i) =>
    journal[i] ? updateEntry(row, journal[i]) : row.remove(),
  );
  const label = entries.querySelector<HTMLElement>(".field-journal__label");
  if (label) label.hidden = !journal.length;
}
