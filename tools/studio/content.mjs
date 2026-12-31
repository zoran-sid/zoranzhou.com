import { slug as slugify } from "github-slugger";
import { publicTicket } from "./ticket.mjs";
import { parse, stringify } from "yaml";
import { readFile, commit } from "./github.mjs";
import { uid, field, date, check } from "./media.mjs";
import { isPublicData, hasReadableBody } from "../../src/lib/content-policy.ts";
import {
  parseMediaTable,
  serializeMediaTable,
} from "../../scripts/media/markdown.ts";
const settings = "src/data/studio.json",
  shelf = "src/content/media.md";
export const article =
  /^src\/content\/(?:blog|essays|research)\/[^/\\.][^/\\?#]*\.md$/u;
const editable = (path) =>
  article.test(path) ||
  /^src\/content\/blog\/notes\/note-[a-f0-9-]{36}\.md$/.test(path);
const genres = ["note", "blog", "weekly", "travel"];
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
      .filter((v) => v.type === "blob" && editable(v.path))
      .map((v) => v.path);
  }
  check(editable(path));
  const { sha, text } = await readFile(git, path);
  const { data, body } = unpack(text);
  check(
    !data.draft && (!data.publication || data.publication === "approved"),
    "仅编辑已发布的普通文章。",
  );
  if (d.publicOnly)
    check(
      isPublicData(data) && hasReadableBody({ body }) && data.format !== "note",
      "仅支持已发布且有正文的 Markdown 文章。",
    );
  return {
    kind:
      data.format === "note"
        ? "note"
        : data.format === "travel"
          ? "travel"
          : data.tags?.includes("周记")
            ? "weekly"
            : "blog",
    path,
    sha,
    clock: data.format === "note" ? String(data.date).slice(11, 16) : undefined,
    body,
    title: data.title,
    lang: data.lang || "zh-CN",
    date: String(data.date).slice(0, 10),
    description: data.description || "",
    tags: (data.tags || []).join("，"),
    slug: data.slug || articleSlug(path),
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
      for (const key of [
        "home",
        "about",
        "now",
        ...(d.copy[lang].headline === undefined ? [] : ["headline"]),
      ])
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
  const path =
    d.path ||
    (d.kind === "note"
      ? "src/content/blog/notes/note-" + d.id + ".md"
      : "src/content/blog/" + d.slug + ".md");
  check(editable(path));
  const data = old
    ? unpack(old).data
    : {
        slug: d.slug,
        format:
          d.kind === "note" ? "note" : d.kind === "travel" ? "travel" : "essay",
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
      !data.draft && (!data.publication || data.publication === "approved"),
    );
    data.updated = new Date(Date.now() + 28800000).toISOString().slice(0, 10);
  }
  data.title = field(d.title, 140, true);
  data.description = field(d.description || "", 500);
  check(
    data.lang === undefined ? d.lang === "zh-CN" : data.lang === d.lang,
    "语言与原文不一致。",
  );
  check(!data.slug || data.slug === d.slug, "网址与原文不一致。");
  const originalDate = String(data.date);
  data.date = date(d.date);
  if (data.format === "note") {
    check(/^([01]\d|2[0-3]):[0-5]\d$/.test(d.clock), "请填写随记时间。");
    data.date = originalDate.startsWith(d.date + "T" + d.clock)
      ? originalDate
      : d.date + "T" + d.clock + ":00+08:00";
  } else if (old && originalDate.startsWith(d.date + "T")) {
    data.date = originalDate;
  }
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
function checkMarkdown(body) {
  let fence;
  const plain = [];
  for (const line of body.split(/\r?\n/)) {
    if (fence) {
      if (fence.test(line)) fence = null;
      continue;
    }
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (marker)
      fence = new RegExp(
        "^ {0,3}" + marker[1][0] + "{" + marker[1].length + ",}\\s*$",
      );
    else plain.push(line);
  }
  check(!fence, "代码块缺少结束标记。");
  const text = plain.join("\n").replace(/`[^`\n]+`/g, "");
  check(!/!\[[^\]]*\]\(\s*(?:\)|$)/m.test(text), "图片缺少地址。");
  check(!/^(?:<<<<<<< |>>>>>>> )/m.test(text), "正文里还有未处理的合并标记。");
  return text;
}

function articleSlug(path) {
  return path
    .split("/")
    .slice(3)
    .join("/")
    .replace(/\.mdx?$/, "")
    .split("/")
    .map((x) => slugify(x))
    .join("/")
    .replace(/\/index$/, "");
}

// Reuse metadata only while both the file name and Git blob are unchanged.
export async function cataloguePosts(env, git, files) {
  if (!files) {
    const { tree, truncated } = await git("/git/trees/main?recursive=1");
    check(!truncated, "文章目录不完整，请稍后再试。");
    files = tree;
  }
  const posts = files.filter(
    (x) =>
      x.type === "blob" &&
      /^src\/content\/(?:blog|essays|research)\/.+\.mdx?$/.test(x.path),
  );
  const cache =
    (await env.INDEX?.get("studio/routes-v1", "json").catch(() => null)) || {};
  const items = [];
  let updated = false;
  for (let i = 0; i < posts.length; i += 4) {
    const batch = await Promise.all(
      posts.slice(i, i + 4).map(async ({ path, sha }) => {
        if (sha && cache[path]?.sha === sha) return cache[path];
        const file = await readFile(git, path);
        const { data, body } = unpack(file.text);
        const slug = data.slug || articleSlug(path);
        updated = true;
        return {
          path,
          sha: file.sha,
          slug,
          title: data.title,
          lang: data.lang || "zh-CN",
          date: String(data.date).slice(0, 10),
          editable:
            editable(path) &&
            !data.draft &&
            (!data.publication || data.publication === "approved"),
          empty: !body.trim(),
          translationKey: data.translationKey,
        };
      }),
    );
    items.push(...batch);
  }
  if (updated)
    await env.INDEX?.put(
      "studio/routes-v1",
      JSON.stringify(Object.fromEntries(items.map((x) => [x.path, x]))),
      { expirationTtl: 604800 },
    ).catch(() => {});
  return items;
}
async function checkAddress(env, git, tree, d) {
  const conflict = "这个网址已使用，请修改网址末尾。";
  check(
    !tree.some((x) => x.path === "src/content/blog/" + d.slug + ".md"),
    conflict,
  );
  const posts = await cataloguePosts(env, git, tree);
  check(
    !posts.some(
      (x) =>
        x.path.startsWith("src/content/blog/") &&
        x.lang === d.lang &&
        x.slug === d.slug,
    ),
    conflict,
  );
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
    check(path === settings || path === shelf || editable(path));
    old = await readFile(git, path);
    check(
      d.sha === old.sha,
      "文件已更新，请重新打开最新版本。当前草稿仍保留。",
    );
  } else check(!d.sha);
  const result = prepare(d, old?.text);
  check(!path || result.path === path);
  if (genres.includes(d.kind)) {
    const plain = checkMarkdown(d.body);
    const local = [...plain.matchAll(/!\[[^\]]*\]\(\s*\/?([^\s)]+)\s*\)/g)]
      .map((m) => m[1])
      .filter(
        (path) => !path.startsWith("https://") && !path.startsWith("asset/"),
      );
    if (!old || local.length) {
      const { tree, truncated } = await git("/git/trees/main?recursive=1");
      check(!truncated, "仓库目录不完整，请稍后重试。");
      for (const path of local) {
        const file = "public/" + decodeURIComponent(path.split(/[?#]/)[0]);
        check(
          tree.some((x) => x.path === file && x.type === "blob"),
          "找不到站内配图 " + file,
        );
      }
      if (!old) await checkAddress(env, git, tree, d);
    }
  }
  const images = d.kind === "ticket" ? [] : assetIds(d.body || "");
  check(images.length <= 24, "每篇最多 24 张上传配图。");
  const uploads = [];
  for (const id of images) {
    check(uid.test(id));
    const image = await (env.PRIVATE.head
      ? env.PRIVATE.head("assets/" + id)
      : env.PRIVATE.get("assets/" + id));
    check(image, "找不到草稿配图，请重新选择。");
    uploads.push(id);
  }
  for (const id of uploads) {
    const image = await env.PRIVATE.get("assets/" + id);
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
        ? ""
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
      editable(path) ||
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
