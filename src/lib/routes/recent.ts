import { mobileJourneys } from "./mobile-list";
async function loadOutline(row: HTMLElement) {
  try {
    const response = await fetch(
      "/api/journeys?id=" + row.dataset.runId + "&preview=1",
      {
        signal: AbortSignal.timeout(5500),
      },
    );
    if (!response.ok) return;
    const outline = await response.json();
    if (
      !outline?.d ||
      !Number.isFinite(outline.x) ||
      !Number.isFinite(outline.y)
    )
      return;
    const svg = row.querySelector(".run-outline")!;
    svg.querySelector("circle")!.setAttribute("cx", outline.x);
    svg.querySelector("circle")!.setAttribute("cy", outline.y);
    svg.querySelector("path")!.setAttribute("d", outline.d);
  } catch {
    // The link and run summary remain usable without a preview.
  }
}

export async function recentJourneys() {
  const locale = document.documentElement.lang;
  const zh = locale === "zh-CN";
  const runs = document.querySelector<HTMLOListElement>(".running-list");
  const timeline = document.querySelector(".personal-page .timeline-year");
  if (!runs && !timeline) return;
  const items = await mobileJourneys(locale);
  for (const item of items) {
    const isRun = !!runs;
    if (
      runs &&
      (item.kind !== "run" ||
        runs.querySelector(`[data-run-id="${item.slug}"]`))
    )
      continue;
    let list: Element | null = runs;
    if (!list && timeline) {
      const year = item.date.slice(0, 4);
      let section = document.getElementById("year-" + year)?.closest("section");
      if (!section) {
        const sections = Array.from(
          document.querySelectorAll(".timeline-year"),
        );
        section = timeline.cloneNode(true) as HTMLElement;
        const heading = section.querySelector("h2")!;
        heading.id = "year-" + year;
        heading.textContent = year;
        section.setAttribute("aria-labelledby", heading.id);
        section.querySelector("ol")!.replaceChildren();
        const next = sections.find(
          (el) => el.querySelector("h2")!.textContent! < year,
        );
        if (next) next.before(section);
        else sections.at(-1)!.after(section);
      }
      list = section.querySelector("ol");
    }
    if (!list) continue;
    const template = isRun
      ? runs!.firstElementChild
      : timeline!.querySelector("li");
    if (!template) continue;
    const row = template.cloneNode(true) as HTMLElement;
    const anchor = row.querySelector("a")!;
    anchor.href = item.url;
    const time = row.querySelector("time")!;
    time.dateTime = item.date;
    time.textContent = item.dateLabel;
    if (isRun) {
      row.dataset.runId = item.slug;
      row.querySelector(".run-outline path")!.removeAttribute("d");
      row.querySelector("h3")!.textContent = item.title;
      row.querySelector("p")!.textContent = item.location;
      const values = row.querySelectorAll("dd");
      values[0].textContent = item.distance || "—";
      values[1].textContent = item.duration || "—";
    } else {
      anchor.textContent = item.title;
      row.querySelector(".moment-meta span")!.textContent = zh
        ? "路上的记录"
        : "A journey";
      const summary = row.querySelector("p") ?? document.createElement("p");
      summary.textContent = [item.location, item.distance].join(" · ");
      row.querySelector("article")!.append(summary);
    }
    const next = Array.from(list.children).find(
      (el) =>
        Date.parse(el.querySelector("time")!.dateTime) < Date.parse(item.date),
    );
    list.insertBefore(row, next ?? null);
    if (isRun && list.children.length > 3) list.lastElementChild!.remove();
  }

  if (!runs) return;
  // Only request phone previews for the three rows left after sorting.
  const pending = Array.from(runs.querySelectorAll<HTMLElement>("li")).filter(
    (row) =>
      items.some((item) => item.slug === row.dataset.runId) &&
      !row.querySelector(".run-outline path[d]"),
  );
  if (!pending.length) return;
  if (!("IntersectionObserver" in window))
    return void pending.forEach(loadOutline);
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      pending.forEach(loadOutline);
    },
    { rootMargin: "400px" },
  );
  observer.observe(runs);
}
