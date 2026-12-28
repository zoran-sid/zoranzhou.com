// Runs in GitHub Actions. Only published content and public feed metadata enter Studio.
import { readFile, readdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { parse } from "yaml";
import { slug } from "github-slugger";
import { XMLParser } from "fast-xml-parser";
import { isPublicData, hasReadableBody } from "../../src/lib/content-policy.ts";
import { parseMediaList, mediaDate } from "../../src/lib/media/list.ts";
import { table } from "./content.mjs";

const root = "src/content/";
const site = "https://zoranzhou.com";
export function source(collection, file, text) {
  const match = text
    .replace(/^\uFEFF/, "")
    .match(/^---\r?\n([\s\S]+?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return;
  const d = parse(match[1]);
  if (!isPublicData(d) || !d.title || !d.date) return;
  const body = match[2]
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/^import .*?from .*?;$/gm, "")
    .trim();
  const route = collection === "routes",
    ticket = collection === "tickets";
  if (!ticket && !route && !hasReadableBody({ body })) return;
  const key =
    d.slug ||
    file
      .replace(/\.mdx?$/, "")
      .split("/")
      .map((s) => slug(s))
      .join("/")
      .replace(/\/index$/, "");
  const lang = d.lang || "zh-CN";
  const kind = route
    ? "足迹"
    : ticket
      ? "票根"
      : d.format === "note"
        ? "随记"
        : d.format === "travel"
          ? "攻略"
          : /^周记\s*#/.test(d.title)
            ? "周记"
            : "博客";
  const date = new Date(new Date(d.date).getTime() + 28800000)
    .toISOString()
    .slice(0, 10);
  return {
    kind,
    lang,
    title: d.title,
    date,
    url:
      site + "/" + lang + "/" + (route ? "map" : collection) + "/" + key + "/",
    body: route
      ? [d.kind, d.distance && d.distance + " km"].filter(Boolean).join(" ")
      : body,
  };
}
export async function archive() {
  const entries = [];
  for (const dir of ["blog", "essays", "research", "tickets", "routes"]) {
    for (const file of (
      await readdir(root + dir, { recursive: true })
    ).sort()) {
      if (!/\.mdx?$/.test(file) || /(^|\/)_[^/]/.test(file)) continue;
      const item = source(
        dir,
        file,
        await readFile(root + dir + "/" + file, "utf8"),
      );
      if (item) entries.push(item);
    }
  }
  const md = await readFile(root + "media.md", "utf8");
  const marked = new Map(
    ["books", "games"].flatMap((k) =>
      table(md, k).rows.map((r) => [r.id, mediaDate(r.markedDate)]),
    ),
  );
  for (const m of parseMediaList(md)) {
    const date = m.watchedDate || (m.id && marked.get(m.id));
    if (!date) continue;
    entries.push({
      kind: { movies: "电影", tv: "剧集", books: "书", games: "游戏" }[
        m.category
      ],
      date,
      title: m.name,
      status: m.status,
      rating: m.rating || undefined,
      url: m.url,
    });
  }
  return entries.sort((a, b) => b.date.localeCompare(a.date));
}
const feeds = [
  ["GitHub Blog", "https://blog.github.com/feed/"],
  ["AWS Architecture", "https://aws.amazon.com/blogs/architecture/feed/"],
];
async function headlines([publisher, url]) {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  if (!r.ok) throw Error("Feed unavailable");
  const xml = await r.text();
  if (xml.length > 5000000 || /<!DOCTYPE/i.test(xml))
    throw Error("Invalid feed");
  const items = new XMLParser({
    processEntities: false,
    parseTagValue: false,
  }).parse(xml).rss.channel.item;
  return [items]
    .flat()
    .slice(0, 15)
    .map((i) => {
      const link = new URL(i.link);
      if (link.origin !== new URL(url).origin) throw Error("Unexpected host");
      return {
        publisher,
        title: String(i.title).slice(0, 240),
        url: link.href,
        date: new Date(Date.parse(i.pubDate) + 28800000)
          .toISOString()
          .slice(0, 10),
      };
    });
}
export async function collect() {
  const result = await Promise.allSettled(feeds.map(headlines));
  const unavailable = feeds
    .filter((_, i) => result[i].status === "rejected")
    .map(([n]) => n);
  const entries = await archive();
  if (!entries.some((x) => x.kind === "博客")) throw Error("Missing blog");
  const links = result.flatMap((x) => x.value || []);
  console.log(
    "站内记录",
    entries.length,
    "外部选题",
    links.length,
    "缺失来源",
    unavailable.join("、") || "无",
  );
  return { at: new Date().toISOString(), entries, links, unavailable };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const data = await collect();
  if (process.env.GITHUB_ACTIONS === "true") {
    const audience = "https://admin.zoranzhou.com/writing-index";
    const u = new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
    u.searchParams.set("audience", audience);
    const auth = await fetch(u, {
      headers: {
        Authorization: "Bearer " + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN,
      },
      redirect: "error",
    });
    if (!auth.ok) throw Error("GitHub 身份验证失败");
    const { value } = await auth.json();
    const res = await fetch(audience, {
      method: "POST",
      headers: {
        "User-Agent": "Zoran-Studio-GitHub-Actions/1.0",
        Authorization: "Bearer " + value,
        "Content-Type": "application/json",
      },
      redirect: "error",
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      console.warn(
        "响应类型",
        res.headers.get("content-type"),
        res.headers.get("cf-ray"),
        res.headers.get("cf-mitigated"),
        res.headers.get("x-studio-result"),
      );
      throw Error("更新失败 " + res.status);
    }
    console.log("写作素材已更新");
  }
}
