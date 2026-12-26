import { getCollection } from "astro:content";
import type { Locale } from "../i18n/utils";
import { isPublished } from "./content-policy";
import { newestTickets } from "./ticket-model";

export async function getTickets(locale?: Locale) {
  return newestTickets(
    await getCollection(
      "tickets",
      (entry) => isPublished(entry) && (!locale || entry.data.lang === locale),
    ),
  );
}

// An archive sequence, independent of any real booking or collection code.
const filmNumbers = new Map<Locale, Promise<Map<string, string>>>();
export async function filmNumber(locale: Locale, slug: string) {
  let numbers = filmNumbers.get(locale);
  if (!numbers) {
    numbers = getTickets(locale).then(
      (tickets) =>
        new Map(
          tickets
            .filter(({ data }) => data.type === "movie")
            .reverse()
            .map((ticket, index) => [
              ticket.slug,
              String(index + 1).padStart(4, "0"),
            ]),
        ),
    );
    filmNumbers.set(locale, numbers);
  }
  return (await numbers).get(slug);
}
