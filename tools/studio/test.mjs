import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { prepare, loadContent, undo, publish, article } from "./content.mjs";
import { catalogue, details, changeMedia } from "./media.mjs";
import worker, { backup } from "./worker.mjs";
import { onRequest } from "../../functions/api/photography.js";
const draft = {
  kind: "weekly",
  date: "2026-12-27",
  title: "周记 #2",
  body: "第一段",
  id: crypto.randomUUID(),
  slug: "weekly-2026-12-27",
  lang: "zh-CN",
  tags: "周记，生活",
};
const data = (s) => parse(s.split("---\n")[1]);
test("public post layout and path allowlist", () => {
  const { text, path } = prepare(draft);
  assert.equal(path, "src/content/blog/weekly-2026-12-27.md");
  assert.equal(data(text).publication, "approved");
  assert.equal(
    data(prepare({ ...draft, kind: "travel" }).text).format,
    "travel",
  );
  assert.throws(() => prepare({ ...draft, slug: "../test" }));
  assert.throws(() => prepare({ ...draft, body: "<!-- -->" }));
  for (const file of [
    "src/content/blog/notes/test.md",
    "src/content/blog/page.mdx",
    "src/content/blog/../now.md",
    "src/data/now.ts",
  ])
    assert.equal(article.test(file), false);
});
test("three private photos become public only when publishing, stale edits and rollbacks fail safely", async () => {
  const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  const d = {
    ...draft,
    body: ids.map((id) => "![](/asset/" + id + ".jpg)").join("\n"),
  };
  const files = [];
  const env = {
    PRIVATE: { get: async (id) => ({ body: id }) },
    MEDIA: { put: async (key) => files.push(key) },
  };
  const git = async (path, method, input) => {
    if (path.startsWith("/git/trees/")) return { tree: [] };
    if (method === "PUT") {
      assert.equal(files.length, 3);
      const markdown = Buffer.from(input.content, "base64").toString();
      assert.doesNotMatch(markdown, /\/asset\//);
      assert.equal(
        markdown.match(/https:\/\/e5d9f02.webp.fi\/studio/g).length,
        3,
      );
      return { commit: { sha: "abc" } };
    }
    if (path.startsWith("/commits/"))
      return {
        files: [
          {
            filename: "src/content/blog/weekly-2026-12-27.md",
            sha: "old",
            status: "added",
          },
        ],
      };
    return {
      content: Buffer.from(prepare(draft).text).toString("base64"),
      sha: "changed",
    };
  };
  const published = await publish(env, git, d);
  assert.equal(published.sha, "abc");
  await assert.rejects(undo(git, published), /后续修改/);
  await assert.rejects(
    publish(env, git, { ...d, path: published.path, sha: "old" }),
    /文件已更新/,
  );
});
test("profile and bookshelf updates preserve other fields", async () => {
  const path = "src/content/media.md",
    text = readFileSync(path, "utf8");
  const { rows } = await loadContent(
    async () => ({ content: Buffer.from(text).toString("base64") }),
    { kind: "books" },
  );
  const changed = prepare(
    {
      id: crypto.randomUUID(),
      kind: "books",
      index: 0,
      row: { ...rows[0], rating: "3" },
    },
    text,
  );
  assert.equal(changed.text.split("## books")[0], text.split("## books")[0]);
  assert.equal(changed.text.split("## games")[1], text.split("## games")[1]);
  const old = readFileSync("src/data/studio.json", "utf8");
  const copy = JSON.parse(old);
  copy.en.now = "New focus";
  assert.deepEqual(
    JSON.parse(
      prepare({ id: crypto.randomUUID(), kind: "settings", copy }, old).text,
    ),
    copy,
  );
});
function bucket() {
  const map = new Map();
  return {
    get: async (key) => map.get(key),
    head: async (key) => map.get(key),
    list: async ({ prefix }) => ({
      objects: [...map.values()].filter((f) => f.key.startsWith(prefix)),
    }),
    put: async (key, value, opts = {}) => {
      const file = {
        key,
        uploaded: new Date(),
        etag: crypto.randomUUID(),
        ...opts,
        body: value,
        arrayBuffer: async () => value,
        text: async () => value,
        json: async () => JSON.parse(value),
      };
      map.set(key, file);
      return file;
    },
  };
}
test("photography restores the original and keeps shortcut deduplication while withdrawn", async () => {
  const env = { MEDIA: bucket(), PRIVATE: bucket() };
  const id = "a".repeat(64),
    key = "photography/v1/" + id + ".jpg",
    bytes = Uint8Array.of(1, 2, 3);
  const meta = { source: "b".repeat(64), width: "50", height: "40" };
  await env.MEDIA.put(key, bytes, { customMetadata: meta });
  await backup(env);
  assert.deepEqual((await env.PRIVATE.get("backup/" + key)).body, bytes);
  const api = async () =>
    (
      await onRequest({
        request: new Request("https://zoranzhou.com/api/photography"),
        env: { PHOTOGRAPHY: env.MEDIA },
      })
    ).json();
  const d = await details(env, id, false);
  await changeMedia(env, {
    ...d,
    action: "edit",
    title: "夜色",
    date: "",
    caption: "",
    location: "香港",
  });
  assert.equal((await api())[0].title, "夜色");
  await changeMedia(env, {
    ...(await details(env, id, false)),
    action: "remove",
  });
  assert.equal((await api()).length, 0);
  assert.equal((await env.MEDIA.get(key)).customMetadata.source, meta.source);
  assert.equal((await env.MEDIA.get(key)).body.length, 0);
  assert.equal((await catalogue(env, "photo"))[0].withdrawn, true);
  await changeMedia(env, {
    ...(await details(env, id, false)),
    action: "restore",
  });
  assert.deepEqual((await env.MEDIA.get(key)).body, bytes);
  assert.equal((await api())[0].location, "香港");
});
test("no anonymous draft, image, or media reads and no cross-origin updates", async () => {
  const env = { PRIVATE: bucket() },
    origin = "https://admin.zoranzhou.com";
  for (const path of [
    "/api/drafts",
    "/asset/" + draft.id + ".jpg",
    "/file/" + "a".repeat(64),
    "/app.js",
  ]) {
    const r = await worker.fetch(new Request(origin + path), env);
    assert.equal(r.status, 401);
    assert.match(r.headers.get("Cache-Control"), /no-store/);
  }
  const id = crypto.randomUUID();
  await env.PRIVATE.put("session/" + id, "");
  const get = env.PRIVATE.get;
  env.PRIVATE.get = async (key) => ({
    ...(await get(key)),
    text: async () => String(Date.now() + 10000),
  });
  assert.equal(
    (
      await worker.fetch(
        new Request(origin + "/api/save", {
          method: "POST",
          headers: {
            Origin: "https://zoranzhou.com",
            Cookie: "__Host-login=" + id,
            "X-Studio": "1",
          },
        }),
        env,
      )
    ).status,
    403,
  );
});

import { call, tools, openRevision } from "./writing.mjs";
import { source, archive } from "./sources.mjs";
import { allowed } from "./ingest.mjs";
import { allowedRedirect } from "./mcp.mjs";
const blogURL = "https://zoranzhou.com/zh-CN/blog/my-post/";
const blogPath = "src/content/blog/My Post.md";
const originalPost =
  "---\ntitle: 旧文\nlang: zh-CN\ndate: 2024-04-05T19:30:00+08:00\ntags: [技术]\ntranslationKey: pair\n---\n正文 ![](/image.jpg)\n<!-- keep -->";
function articleRepo(files) {
  return async () =>
    async (path, method = "GET") => {
      assert.equal(method, "GET");
      if (path.startsWith("/git/trees/"))
        return {
          tree: Object.entries(files).map(([path, { sha }]) => ({
            path,
            sha,
            type: "blob",
          })),
        };
      const { sha, text } =
        files[
          decodeURIComponent(path.slice("/contents/".length).split("?")[0])
        ];
      return { sha, content: Buffer.from(text).toString("base64") };
    };
}
test("MCP opens private revisions by exact public URL and keeps manual edits and translations separate", async () => {
  const env = { PRIVATE: bucket() };
  const files = {
    [blogPath]: { sha: "old", text: originalPost },
    "src/content/blog/My Post.en.md": {
      sha: "en",
      text: originalPost
        .replace("zh-CN", "en")
        .replace("title:", "slug: my-post\ntitle:"),
    },
  };
  const repo = articleRepo(files);
  const first = await openRevision(env, blogURL + "?from=home#section", repo);
  assert.equal(first.created, true);
  assert.equal(first.draft.path, blogPath);
  assert.equal(first.draft.date, "2024-04-05");
  assert.equal(first.draft.slug, "my-post");
  assert.equal(first.draft.sha, "old");
  assert.equal(first.draft.body, "正文 ![](/image.jpg)\n<!-- keep -->");
  assert.equal(
    tools.find((t) => t.name === "open_revision").annotations.readOnlyHint,
    false,
  );
  const edit = await call(env, "save_draft", {
    id: first.draft.id,
    etag: first.etag,
    title: "我改过的标题",
    body: "已手改",
  });
  const second = await openRevision(env, blogURL.slice(0, -1), repo);
  assert.equal(second.created, false);
  assert.equal(second.draft.id, first.draft.id);
  assert.equal(second.etag, edit.etag);
  assert.equal(second.draft.body, "已手改");
  const result = prepare(second.draft, originalPost);
  assert.equal(result.path, blogPath);
  assert.equal(data(result.text).translationKey, "pair");
  assert.equal(data(result.text).date, "2024-04-05T19:30:00+08:00");
  const en = await openRevision(env, blogURL.replace("zh-CN", "en"), repo);
  assert.notEqual(en.draft.id, first.draft.id);
  files[blogPath].sha = "new";
  await assert.rejects(openRevision(env, blogURL, repo), /合并旧修订/);
  assert.equal((await call(env, "list_drafts")).items.length, 2);
});
test("MCP reuses pre-existing Studio revisions and refuses ambiguous copies", async () => {
  const env = { PRIVATE: bucket() };
  const repo = articleRepo({ [blogPath]: { sha: "old", text: originalPost } });
  const legacy = async (id) =>
    env.PRIVATE.put(
      "draft/" + id,
      JSON.stringify({ ...draft, id, path: blogPath, sha: "old" }),
      { customMetadata: { kind: "weekly" } },
    );
  const id = crypto.randomUUID();
  await legacy(id);
  assert.equal((await openRevision(env, blogURL, repo)).draft.id, id);
  await legacy(crypto.randomUUID());
  await assert.rejects(openRevision(env, blogURL, repo), /多份修订/);
});
test("MCP refuses external URLs, private content, empty articles and unsupported files", async () => {
  const env = { PRIVATE: bucket() };
  for (const url of [
    "https://example.com/zh-CN/blog/my-post/",
    "https://zoranzhou.com/en/map/my-post/",
    "https://zoranzhou.com/zh-CN/blog/",
  ]) {
    await assert.rejects(call(env, "open_revision", { url }), /站内网址/);
  }
  await assert.rejects(
    call(env, "open_revision", { url: blogURL, path: blogPath }),
    /工具参数/,
  );
  for (const flag of [
    "draft: true",
    "published: false",
    "format: essay",
    "publication: draft",
    "publication: approved\nformat: note",
  ]) {
    const repo = articleRepo({
      [blogPath]: {
        sha: "old",
        text: originalPost.replace("title:", flag + "\ntitle:"),
      },
    });
    await assert.rejects(openRevision(env, blogURL, repo), /已发布/);
  }
  for (const [path, text] of [
    [blogPath, originalPost.split("正文")[0]],
    [blogPath + "x", originalPost],
  ]) {
    await assert.rejects(
      openRevision(env, blogURL, articleRepo({ [path]: { sha: "old", text } })),
      /已发布/,
    );
  }
  assert.equal((await call(env, "list_drafts")).items.length, 0);
});
test("concurrent MCP opens converge on one private revision", async () => {
  const vault = bucket(),
    put = vault.put;
  const seen = new Set();
  vault.put = async (key, value, opts) => {
    assert.equal(opts.onlyIf.etagDoesNotMatch, "*");
    if (seen.has(key)) return null;
    seen.add(key);
    return put(key, value, opts);
  };
  const repo = articleRepo({ [blogPath]: { sha: "old", text: originalPost } });
  const [first, second] = await Promise.all(
    [1, 2].map(() => openRevision({ PRIVATE: vault }, blogURL, repo)),
  );
  assert.equal(first.etag, second.etag);
  assert.equal(first.draft.id, second.draft.id);
  assert.equal(seen.size, 1);
});
test("MCP isolates ideas, rejects stale revisions and never accepts publishing arguments", async () => {
  const env = { PRIVATE: bucket() };
  const args = { title: "周记", body: "第一稿", kind: "weekly" };
  await call(env, "capture_idea", { text: "一句口述" });
  assert.equal((await call(env, "list_ideas")).items[0].text, "一句口述");
  const { id, etag } = await call(env, "save_draft", args);
  assert.equal((await call(env, "list_drafts")).items.length, 1);
  const updated = await call(env, "save_draft", {
    ...args,
    id,
    etag,
    body: "第二稿",
  });
  assert.match(updated.url, /#draft/);
  await assert.rejects(call(env, "save_draft", { ...args, id, etag }), /版本/);
  assert.equal((await call(env, "read_draft", { id })).draft.body, "第二稿");
  for (const extra of [
    { confirm: true },
    { path: "src/content/media.md" },
    { kind: "settings" },
    { id },
    { slug: "../index" },
  ])
    await assert.rejects(call(env, "save_draft", { ...args, ...extra }));
  assert.ok(tools.every((t) => !/(publish|delete|discard|undo)/.test(t.name)));
});
test("Hong Kong weekly brief excludes drafts, location, private notes, hidden photos and out-of-range sources", async () => {
  const env = { PRIVATE: bucket(), MEDIA: bucket() };
  const make = (flag) =>
    source(
      "blog",
      "File name.md",
      "\uFEFF---\ntitle: Example\ndate: 2026-12-20T16:01:00Z\n" +
        flag +
        "\n---\nHi<!--secret-->",
    );
  for (const flag of [
    "draft: true",
    "published: false",
    "format: essay",
    "publication: draft",
  ])
    assert.equal(make(flag), undefined);
  const x = make("publication: approved");
  assert.equal(x.date, "2026-12-21");
  assert.equal(x.body, "Hi");
  env.INDEX = { get: async (key) => (await env.PRIVATE.get(key)).json() };
  await env.PRIVATE.put(
    "writing/index",
    JSON.stringify({
      entries: [x, { ...x, date: "2026-12-20", title: "secret" }],
      links: [],
    }),
  );
  await call(env, "capture_idea", { text: "secret" });
  for (const key of ["a", "b"])
    await env.MEDIA.put("photography/v1/" + key.repeat(64) + ".jpg", "", {
      customMetadata: {
        date: x.date,
        title: key === "a" ? "secret" : "ok",
        location: "secret",
        withdrawn: key === "a" ? "true" : "",
      },
    });
  const b = await call(env, "writing_brief", { end: "2026-12-27" });
  assert.equal(b.items.length, 2);
  assert.doesNotMatch(JSON.stringify(b), /secret/);
  assert.equal((await call(env, "read_article", { url: x.url })).body, "Hi");
  await assert.rejects(
    call(env, "read_article", { url: "https://example.org" }),
  );
});
test("archive follows canonical paths and strips ticket and route metadata", async () => {
  const rows = await archive();
  assert.ok(rows.some((x) => x.url.endsWith("/zh-CN/blog/building-blog/")));
  assert.ok(rows.some((x) => x.kind === "随记"));
  assert.ok(rows.some((x) => x.kind === "票根"));
  assert.ok(!rows.some((x) => x.coordinates || x.details || x.photos));
});
test("only the main repository workflow and supported OAuth destinations qualify", () => {
  const p = {
    repository_id: "1111752542",
    repository_owner_id: "109023211",
    ref: "refs/heads/main",
    workflow_ref:
      "zoran-sid/zoranzhou.com/.github/workflows/writing.yml@refs/heads/main",
    event_name: "push",
  };
  assert.ok(allowed(p));
  for (const k of Object.keys(p)) assert.ok(!allowed({ ...p, [k]: "other" }));
  assert.ok(allowedRedirect("https://claude.ai/api/mcp/auth_callback"));
  assert.ok(!allowedRedirect("https://example.org/"));
});
test("publication rejects real slug collisions, incomplete Markdown and missing files before a write", async () => {
  const paths = [
    "weekly-2026-12-26.zh-CN.md",
    "taiwan-seven-days-2026.mdx",
  ].map((name) => "src/content/blog/" + name);
  const git = async (path, method) => {
    assert.equal(method, undefined);
    if (path.startsWith("/git/trees/"))
      return { tree: paths.map((path) => ({ path, type: "blob" })) };
    return {
      content: readFileSync(paths.find((p) => path.includes(p))).toString(
        "base64",
      ),
    };
  };
  for (const slug of ["weekly-2026-12-26", "taiwan-seven-days-2026"])
    await assert.rejects(publish({}, git, { ...draft, slug }), /网址已使用/);
  await assert.rejects(
    publish({}, git, { ...draft, body: "~~~js\n123" }),
    /结束标记/,
  );
  await assert.rejects(
    publish({}, git, { ...draft, body: "![](/missing.png)" }),
    /找不到站内配图/,
  );
  const note = prepare({
    ...draft,
    kind: "note",
    slug: draft.id,
    clock: "19:03",
  });
  assert.match(note.path, /blog\/notes\/note-/);
  assert.equal(data(note.text).date, "2026-12-27T19:03:00+08:00");
});
