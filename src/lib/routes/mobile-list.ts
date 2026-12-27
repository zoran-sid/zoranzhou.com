import { formatDistance, formatDuration } from "./content";
import { kinds, idPattern, type Summary } from "./phone";
export function journey(item: Summary, locale: string) {
  const zh = locale === "zh-CN";
  const [cn, en, accent] = kinds[item.kind];
  const kindLabel = zh ? cn : en;
  const date = item.date + "T12:00:00+08:00";
  return {
    slug: item.id,
    title: item.title,
    kind: item.kind,
    kindLabel,
    accent,
    date,
    dateLabel: new Date(date).toLocaleDateString(zh ? "zh-CN" : "en-GB", {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "Asia/Hong_Kong",
    }),
    location: item.location || kindLabel,
    distance: formatDistance(item.distance),
    duration: formatDuration(item.duration, zh ? "zh-CN" : "en"),
    coordinates: item.coordinates,
    route: [],
    segments: [],
    gpx: "/api/journeys?id=" + item.id,
    url: "/" + locale + "/map/track/?id=" + item.id,
  };
}
export async function mobileJourneys(locale: string) {
  try {
    const response = await fetch("/api/journeys", {
      signal: AbortSignal.timeout(5500),
    });
    if (!response.ok) return [];
    const list: Summary[] = await response.json();
    return list
      .filter((x) => idPattern.test(x.id) && Object.hasOwn(kinds, x.kind))
      .map((x) => journey(x, locale));
  } catch {
    return [];
  }
}
