import { existsSync } from "node:fs";
import source from "../content/media.md?raw";
import covers from "../data/media-covers.json";
import { parseMediaList } from "./media/list";
import { filmIndex, filmTitles } from "./ticket-film";

// Server only. Reuse the same thumbnails as the media shelf, with no network
// requests or changes to the ticket Markdown when a new poster is cached.
const findFilm = filmIndex(parseMediaList(source));
const cache: Record<string, string> = covers;

export function ticketFilm(title: string) {
  const film = findFilm(title);
  const poster = film?.poster && cache[film.poster];
  if (
    !film ||
    !poster ||
    !/^\/media\/covers\/[a-f0-9]+\.webp$/.test(poster) ||
    !existsSync(`public${poster}`)
  )
    return;
  return { ...filmTitles(film), poster, rating: film.rating };
}
