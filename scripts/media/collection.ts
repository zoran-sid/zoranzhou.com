import {
  DEFAULT_USER_AGENT,
  DOUBAN_COLLECTION_URL,
  fetchAllDoubanMovies,
  fetchPage,
  cleanText,
  attribute,
} from "./douban";
import {
  parseMediaTable,
  serializeMediaTable,
  type MediaRow,
} from "./markdown";
import { setTimeout as wait } from "node:timers/promises";
import { readFile, writeFile, rename } from "node:fs/promises";
import { parseMediaList } from "../../src/lib/media/list";
import { cacheMediaCovers } from "./covers";
import { pathToFileURL } from "node:url";
type Section = "books" | "games" | "tv";
const sources = {
  books:
    "https://book.douban.com/people/223079570/collect?start=0&sort=time&rating=all&filter=all&mode=grid",
  games: "https://www.douban.com/people/223079570/games?action=collect",
};
export function parseShelf(html: string, section: "books" | "games") {
  const book = section === "books";
  const blocks = html
    .split(
      book ? /<li\s+class="subject-item"[^>]*>/ : /<a\s+class="game-poster"/,
    )
    .slice(1);
  if (!blocks.length) throw Error("公开收藏为空或网页格式变化");
  return blocks.map((raw) => {
    const s = raw.split("</li>")[0];
    const id = s.match(
      book
        ? /book\.douban\.com\/subject\/(\d+)\//
        : /www\.douban\.com\/game\/(\d+)\//,
    )?.[1];
    const img = s.match(/<img\b[^>]*>/)?.[0] || "";
    const name = book
      ? attribute(s.match(/<h2>[\s\S]*?<a\b[^>]+>/)?.[0] || "", "title") ||
        cleanText(s.match(/<h2>([\s\S]*?)<\/h2>/)?.[1] || "")
      : attribute(img, "alt");
    if (!id || !name) throw Error("标记缺少编号或名称");
    const poster =
      attribute(img, "src")?.replace("/subject/s/", "/subject/l/") || "";
    const info = cleanText(
      s.match(/class="(?:game-meta|pub)">([\s\S]*?)<\/div>/)?.[1] || "",
    );
    const row: MediaRow = {
      id: section + "-" + id,
      name,
      url: book
        ? "https://book.douban.com/subject/" + id + "/"
        : "https://www.douban.com/game/" + id + "/",
      poster: /^https:\/\/img\d*\.doubanio\.com\//.test(poster) ? poster : "",
      status: book ? "read" : "completed",
      rating:
        s.match(book ? /\brating([1-5])-t\b/ : /\ballstar([1-5])0\b/)?.[1] ||
        "",
      markedDate: s.match(/class="date">\s*(\d{4}-\d{2}-\d{2})/)?.[1] || "",
    };
    if (book) row.author = info.split(" / ")[0];
    else {
      row.year = info.match(/^\d{4}/)?.[0] || "";
      row.name = name.replace(/([\u4e00-\u9fff]) ([A-Z][a-z]+ )/, "$1 / $2");
    }
    return row;
  });
}
async function fetchShelf(section: "books" | "games") {
  const url = new URL(sources[section]),
    rows = new Map<string, MediaRow>();
  for (let i = 0; i < 80; i++) {
    const html = await fetchPage(url.href, fetch, DEFAULT_USER_AGENT);
    const page = parseShelf(html, section);
    const before = rows.size;
    for (const r of page) rows.set(r.id, r);
    if (rows.size === before) throw Error("重复分页");
    const next =
      html.match(/class="next"[^>]*>\s*<a[^>]+href="([^"]+)"/)?.[1] ||
      html.match(/<a[^>]*href="([^"]+)"[^>]*>\s*(?:后页|下一页)/)?.[1];
    if (!next) return [...rows.values()];
    const offset = new URL(next.replaceAll("&amp;", "&"), url).searchParams.get(
      "start",
    );
    if (!offset || !/^\d+$/.test(offset)) throw Error("分页参数异常");
    url.searchParams.set("start", offset);
    await wait(2000);
  }
  throw Error("超过分页上限");
}
const aliases = (s: string) =>
  s.split(" / ").map((v) => v.toLowerCase().replace(/[\p{P}\s]/gu, ""));
export function mergeShelf(md: string, section: Section, entries: MediaRow[]) {
  const start = md.indexOf("\n|", md.indexOf("## " + section + "\n")) + 1;
  if (!start || !md.includes("## " + section + "\n") || !entries.length)
    throw Error("找不到媒体表或没有新数据");
  const original = md
    .slice(start)
    .match(/^(?:\|[^\n]+(?:\n|$))+/)?.[0]
    .trimEnd();
  if (!original) throw Error("无效的媒体表");
  const lines = original.split("\n");
  if (!/^\|\s*---/.test(lines[1])) lines.splice(1, 0, "| --- |");
  const table = parseMediaTable(lines);
  const available = new Set(table.rows);
  const rows = entries.map((item) => {
    const exact = [...available].find(
      (r) => r.id === item.id || r.url === item.url,
    );
    const matches = [...available].filter(
      (r) =>
        (section === "books" ||
          !r.year ||
          !item.year ||
          r.year === item.year) &&
        aliases(r.name).some((t) => aliases(item.name).includes(t)),
    );
    const existing = exact || (matches.length === 1 ? matches[0] : null);
    if (!existing) return item;
    available.delete(existing);
    const merged = { ...existing };
    for (const [k, v] of Object.entries(item))
      if (!merged[k] && v) merged[k] = v;
    return merged;
  });
  rows.push(...available);
  const headers = [
    ...new Set([...table.headers, ...entries.flatMap((r) => Object.keys(r))]),
  ];
  if (rows.length < table.rows.length) throw Error("条目减少");
  return (
    md.slice(0, start) +
    serializeMediaTable({ headers, rows }).join("\n") +
    md.slice(start + original.length)
  );
}
async function sync() {
  const file = "src/content/media.md";
  let md = await readFile(file, "utf8");
  const failures = [];
  for (const kind of ["books", "games", "tv"] as const) {
    try {
      const rows =
        kind === "tv"
          ? (
              await fetchAllDoubanMovies({
                url: DOUBAN_COLLECTION_URL.replace("type=all", "type=tv"),
              })
            ).map((r) => ({ ...r }) as MediaRow)
          : await fetchShelf(kind);
      md = mergeShelf(md, kind, rows);
      console.log(kind, rows.length);
    } catch (e) {
      console.warn("::warning::保留原有 " + kind + " 记录。" + String(e));
      failures.push(kind);
    }
    await wait(2000);
  }
  if (failures.length === 3) throw Error("豆瓣未返回可用的书影音游数据");
  if (process.argv.includes("--dry-run")) return;
  await cacheMediaCovers(
    process.cwd(),
    parseMediaList(md).filter(
      (i) =>
        i.category !== "movies" &&
        i.poster?.match(/^https:\/\/img\d*\.doubanio\.com\//),
    ),
    "[收藏]",
  );
  await writeFile(file + ".tmp", md);
  await rename(file + ".tmp", file);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await sync();
