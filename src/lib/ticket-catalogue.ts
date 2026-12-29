import { existsSync } from "node:fs";
import source from "../content/media.md?raw";
import covers from "../data/media-covers.json";
import { parseMediaList } from "./media/list";
import { filmIndex, filmTitles } from "./ticket-film";

// Server only. Reuse the same thumbnails as the media shelf, with no network
// requests or changes to the ticket Markdown when a new poster is cached.
const findFilm = filmIndex(parseMediaList(source));
const cache: Record<string, string> = covers;

const filmAliases = new Map([
  ["終極戰士：殺戮星球", "Predator: Badlands"],
  ["碟中谍7：致命清算（上）", "碟中谍7：致命清算"],
  ["Other Mommy 衣橱里的妈妈咪", "Other Mommy"],
]);

// Exact-title supplements for tickets outside the synced media shelf.
const extraPosters = new Map([
  // https://www.imdb.com/title/tt16287604/
  [
    "穿过寒冬拥抱你",
    "https://m.media-amazon.com/images/M/MV5BNmJmZWE0ZDUtODk2Ni00ZmY1LTg4ZjUtODMxZjhlMjA1MmM5XkEyXkFqcGc%40._V1_.jpg",
  ],
  // https://m.mp.oeeee.com/a/BAAFRD000020220224654887.html
  ["新蝙蝠侠", "https://p1-mp.oeeee.com/202202/24/3500x5186_62173b5ab7b3a.jpg"],
  // https://www.sohu.com/a/790329279_114733
  [
    "默杀",
    "https://q2.itc.cn/q_70/images01/20240703/879f5787d3924658be6ced99262e2f02.jpeg",
  ],
]);

export function ticketFilm(title: string) {
  const film = findFilm(filmAliases.get(title) ?? title);
  const poster =
    (film?.poster && cache[film.poster]) ||
    cache[extraPosters.get(title) ?? ""];
  if (
    !poster ||
    !/^\/media\/covers\/[a-f0-9]+\.webp$/.test(poster) ||
    !existsSync(`public${poster}`)
  )
    return;
  return {
    ...filmTitles(film ?? { name: title }),
    poster,
    rating: film?.rating ?? 0,
  };
}
