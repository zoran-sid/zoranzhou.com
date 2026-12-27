import { mobileJourneys } from "./mobile-list";
export async function recentJourneys() {
  const locale = document.documentElement.lang;
  const zh = locale === "zh-CN";
  const runs = document.querySelector<HTMLOListElement>(".running-list");
  const timeline = document.querySelector(".personal-page .timeline-year");
  if (!runs && !timeline) return;
  const items = await mobileJourneys(locale);
  for (const item of items) {
    const isRun = !!runs;
    if (isRun && item.kind !== "run") continue;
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
}
