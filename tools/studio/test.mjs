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
