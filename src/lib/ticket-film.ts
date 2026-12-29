import { mediaTitle, type MediaListItem } from "./media/list";

function titleKey(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s《》「」“”/·:：-]+/gu, "");
}

/** A CMS title can be either name or both names, in either order. Never
 * guess from a substring, the purchase date, or which poster is available. */
export function filmIndex(items: MediaListItem[]) {
  const films = new Map<string, MediaListItem | null>();
  for (const film of items) {
    if (film.category !== "movies") continue;
    const names = new Set(
      [...film.name.split(" / "), film.nameEn].filter((name): name is string =>
        Boolean(name),
      ),
    );
    for (const name of names) {
      for (const other of ["", ...names]) {
        if (other === name) continue;
        const key = titleKey(name + other);
        if (!key) continue;
        const existing = films.get(key);
        films.set(
          key,
          existing === undefined || existing === film ? film : null,
        );
      }
    }
  }
  return (title: string) => films.get(titleKey(title)) ?? undefined;
}

export function filmTitles(film: Pick<MediaListItem, "name" | "nameEn">) {
  const primary = mediaTitle(film, "zh-CN");
  const english = mediaTitle(film, "en");
  // Reserve a row per glyph. Longer titles get the whole width under the filmstrip.
  const spine = /^\p{Script=Han}{1,8}$/u.test(primary)
    ? Array.from(primary)
    : [];
  return {
    primary,
    alternate: english === primary ? undefined : english,
    spine,
  };
}
