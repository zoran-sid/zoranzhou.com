import { publicTicket } from "./ticket.mjs";
import { parse, stringify } from "yaml";
import { readFile, commit } from "./github.mjs";
import { uid, field, date, check } from "./media.mjs";
import {
  parseMediaTable,
  serializeMediaTable,
} from "../../scripts/media/markdown.ts";
const settings = "src/data/studio.json",
  shelf = "src/content/media.md";
export const article =
  /^src\/content\/(?:blog|essays|research)\/[^/\\.][^/\\?#]*\.md$/u;
const genres = ["blog", "weekly", "travel"];
const bookStatus = ["read", "reading", "want-to-read", "on-hold", "dropped"];
function unpack(text) {
  const m = text
    .replace(/^\uFEFF/, "")
    .match(/^---\r?\n([\s\S]+?)\r?\n---\r?\n([\s\S]*)$/);
  check(m, "该文件使用特殊格式，请从 GitHub 编辑。");
  return { data: parse(m[1]), body: m[2].trim() };
}
export function table(text, kind) {
  check(["books", "games"].includes(kind));
  const heading = text.indexOf("## " + kind + "\n");
  check(heading >= 0);
  const start = text.indexOf("\n|", heading) + 1;
  const original = text
    .slice(start)
    .match(/^(?:\|[^\n]+(?:\n|$))+/)?.[0]
    .trimEnd();
  check(start && original);
  const data = parseMediaTable(original.split("\n"));
  return {
    ...data,
    write: () =>
      text.slice(0, start) +
      serializeMediaTable(data).join("\n") +
      text.slice(start + original.length),
  };
}
export async function loadContent(git, d) {
  const path = d.path;
  if (d.kind === "settings") {
    const { sha, text } = await readFile(git, settings);
    return { sha, copy: JSON.parse(text) };
  }
  if (["books", "games"].includes(d.kind)) {
    const { sha, text } = await readFile(git, shelf);
    return { sha, rows: table(text, d.kind).rows };
  }
  if (!path) {
    const { tree } = await git("/git/trees/main?recursive=1");
    return tree
      .filter((v) => v.type === "blob" && article.test(v.path))
      .map((v) => v.path);
  }
  check(article.test(path));
  const { sha, text } = await readFile(git, path);
  const { data, body } = unpack(text);
  check(
    !data.draft &&
      (!data.publication || data.publication === "approved") &&
      data.format !== "note",
    "仅编辑已发布的普通文章。",
  );
  return {
    kind:
      data.format === "travel"
        ? "travel"
        : data.tags?.includes("周记")
          ? "weekly"
          : "blog",
    path,
    sha,
    body,
    title: data.title,
    lang: data.lang || "zh-CN",
    date: String(data.date).slice(0, 10),
    description: data.description || "",
    tags: (data.tags || []).join("，"),
    slug:
      data.slug ||
      path
        .split("/")
        .pop()
        .slice(0, -3)
        .toLowerCase()
        .replaceAll(" ", "-")
        .replaceAll(".", ""),
  };
}
const imgPattern = /(?<![A-Za-z0-9.])\/asset\/([0-9a-f-]{36})\.jpg/g;
export const assetIds = (body) => [
  ...new Set([...body.matchAll(imgPattern)].map((m) => m[1])),
];
export function prepare(d, old) {
  check(uid.test(d.id));
  if (d.kind === "ticket") return publicTicket(d);
  if (d.kind === "settings") {
    const copy = JSON.parse(old);
    for (const lang of ["zh-CN", "en"])
      for (const key of ["home", "about", "now"])
        copy[lang][key] = field(d.copy[lang][key], 1000, true);
    return {
      path: settings,
      text: JSON.stringify(copy, null, 2) + "\n",
      message: "更新首页介绍、个人简介与近况",
    };
  }
  if (["books", "games"].includes(d.kind)) {
    const t = table(old, d.kind);
    const row = d.index === -1 ? { id: "studio-" + d.id } : t.rows[d.index];
    check(row && Number.isInteger(d.index));
    const books = d.kind === "books";
    for (const k of [
      "name",
      "year",
      "rating",
      "poster",
      "url",
      "status",
      ...(books ? ["nameEn", "author"] : []),
    ])
      row[k] = field(
        d.row[k] || "",
        k === "poster" || k === "url" ? 800 : 180,
        k === "name",
      ).replace(/[\r\n]/g, " ");
    check(!row.year || /^\d{4}$/.test(row.year), "请填写四位年份。");
    check(!row.rating || /^[1-5]$/.test(row.rating));
    check(
      (books
        ? bookStatus
        : ["playing", "completed", "want-to-play", "on-hold", "dropped"]
      ).includes(row.status),
    );
    for (const value of [row.poster, row.url])
      if (value) {
        const u = new URL(value);
        check(
          u.protocol === "https:" && !u.username && !u.password,
          "请输入 HTTPS 网址。",
        );
      }
    if (d.index === -1) {
      check(
        !t.rows.some(
          (r) => r.name === row.name || (row.url && r.url === row.url),
        ),
        "条目已存在，请编辑原记录。",
      );
      t.rows.unshift(row);
    }
    return {
      path: shelf,
      text: t.write(),
      message: "更新" + (books ? "书架" : "游戏记录") + "《" + row.name + "》",
    };
  }
  check(genres.includes(d.kind));
  const path = d.path || "src/content/blog/" + d.slug + ".md";
  check(article.test(path));
  const data = old
    ? unpack(old).data
    : {
        slug: d.slug,
        format: d.kind === "travel" ? "travel" : "essay",
        lang: d.lang,
        author: "Zoran",
        maturity: "growing",
        draft: false,
        publication: "approved",
      };
  if (!old)
    check(
      /^[a-z0-9][a-z0-9-]{2,79}$/.test(d.slug) &&
        ![
          "index",
          "page",
          "formats",
          "tags",
          "categories",
          "topics",
          "search",
        ].includes(d.slug) &&
        ["zh-CN", "en"].includes(d.lang),
      "网址仅用小写英文、数字与短横线，长度 3 至 80。",
    );
  else {
    check(
      !data.draft &&
        (!data.publication || data.publication === "approved") &&
        data.format !== "note",
    );
    data.updated = new Date(Date.now() + 28800000).toISOString().slice(0, 10);
  }
  data.title = field(d.title, 140, true);
  data.description = field(d.description || "", 500);
  data.date = date(d.date);
  data.tags = [
    ...new Set(
      field(d.tags || "", 500)
        .split(/[,，]/)
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ];
  check(
    data.tags.every((t) => !/[\/#?\\]/.test(t)),
    "标签请用逗号分隔。",
  );
  const body = field(d.body, 200000, true);
  check(body.replace(/<!--[\s\S]*?-->/g, "").trim(), "请填写正文。");
  const publicBody = body.replace(
    imgPattern,
    "https://e5d9f02.webp.fi/studio/v1/$1.jpg",
  );
  check(
    !publicBody.includes("/asset/") &&
      !/!\[[^\]]*\]\((?!https:\/\/|\/(?!\/))/.test(publicBody),
    "配图请使用上传功能、站内路径或 HTTPS 网址。",
  );
  return {
    path,
    text:
      "---\n" +
      stringify(data, { lineWidth: 0 }) +
      "---\n\n" +
      publicBody +
      "\n",
    message: (old ? "修订" : "发布") + "《" + data.title + "》",
  };
}
export async function publish(env, git, d) {
  const path =
    d.kind === "settings"
      ? settings
      : ["games", "books"].includes(d.kind)
        ? shelf
        : d.path;
  let old;
  if (path) {
    check(path === settings || path === shelf || article.test(path));
    old = await readFile(git, path);
    check(
      d.sha === old.sha,
      "文件已更新，请重新打开最新版本。当前草稿仍保留。",
    );
  } else check(!d.sha);
  const result = prepare(d, old?.text);
  check(!path || result.path === path);
  if (!old && d.kind !== "ticket") {
    const existing = await loadContent(git, {});
    check(
      !existing.some(
        (p) =>
          p
            .split("/")
            .pop()
            .replace(/\.md$/, "")
            .toLowerCase()
            .replaceAll(" ", "-")
            .replaceAll(".", "") === d.slug,
      ),
      "这个网址已使用，请修改网址末尾。",
    );
  }
  const images = d.kind === "ticket" ? [] : assetIds(d.body || "");
  check(images.length <= 24, "每篇最多 24 张上传配图。");
  for (const id of images) {
    check(uid.test(id));
    const image = await env.PRIVATE.get("assets/" + id);
    check(image, "找不到草稿配图，请重新选择。");
    await env.MEDIA.put("studio/v1/" + id + ".jpg", image.body, {
      httpMetadata: { contentType: "image/jpeg" },
    });
  }
  const sha = await commit(
    git,
    result.path,
    old?.sha,
    result.text,
    result.message,
  );
  const href =
    "https://zoranzhou.com/" +
    (d.kind === "ticket" ? "zh-CN" : d.lang || "zh-CN") +
    "/" +
    (d.kind === "ticket"
      ? "tickets/" + d.id + "/"
      : d.kind === "settings"
        ? "now/"
        : d.kind === "books"
          ? "library/"
          : d.kind === "games"
            ? "media/"
            : result.path.split("/")[2] +
              "/" +
              encodeURIComponent(d.slug) +
              "/");
  return { sha, path: result.path, message: result.message, href };
}
export async function undo(git, entry) {
  const { path, sha } = entry;
  check(
    [settings, shelf].includes(path) ||
      article.test(path) ||
      /^src\/content\/tickets\/ticket-[0-9a-f-]{36}\.md$/.test(path),
  );
  const current = await readFile(git, path);
  const published = await git("/commits/" + sha);
  const file = published.files.find((f) => f.filename === path);
  check(file?.sha === current.sha, "已有更新，不能覆盖后续修改。");
  let before = null;
  if (file.status !== "added") {
    const { content } = await git(
      "/contents/" +
        path.split("/").map(encodeURIComponent).join("/") +
        "?ref=" +
        published.parents[0].sha,
    );
    check(content);
    before = new TextDecoder().decode(
      Uint8Array.from(atob(content), (c) => c.charCodeAt(0)),
    );
  }
  const message = "撤回上次修改 " + entry.message;
  return {
    path,
    message,
    sha: await commit(git, path, current.sha, before, message),
  };
}
