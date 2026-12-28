import test from "node:test";
import assert from "node:assert/strict";
import { recognize, publicTicket } from "./ticket.mjs";
import { publish } from "./content.mjs";
import { pair, owner, receive, webhookRequest } from "./telegram.mjs";
import { weekly } from "./week.mjs";
import { report, verify } from "./automation.mjs";
function bucket() {
  const m = new Map();
  return {
    get: async (k) => m.get(k),
    head: async (k) => m.get(k),
    delete: async (k) => m.delete(k),
    list: async ({ prefix }) => ({
      objects: [...m.values()].filter((f) => f.key.startsWith(prefix)),
    }),
    put: async (key, body, o = {}) => {
      const prev = m.get(key);
      if (
        (o.onlyIf?.etagDoesNotMatch === "*" && prev) ||
        (o.onlyIf?.etagMatches && o.onlyIf.etagMatches !== prev?.etag)
      )
        return null;
      const obj = {
        key,
        etag: crypto.randomUUID(),
        uploaded: new Date(),
        customMetadata: o.customMetadata,
        json: async () => JSON.parse(body),
        text: async () => body,
      };
      m.set(key, obj);
      return obj;
    },
  };
}
function studio() {
  return {
    PRIVATE: bucket(),
    MEDIA: bucket(),
    TELEGRAM_TOKEN: "test",
    TELEGRAM_HOOK: "test",
    AI: {
      run: async () => ({
        response: JSON.stringify({
          title: "Morning Light",
          seat: "D4",
          date: "2026-04-16",
          type: "movie",
          collectionCode: "secret",
          ticketNumber: "private",
          photo: "url",
          cinema: "123456789",
        }),
      }),
    },
  };
}
test("ticket screenshots are never in the public commit, only selected fields", async () => {
  const env = studio();
  const d = await recognize(env, "ticket", new Uint8Array([255, 216]));
  assert.equal(d.seat, "D4");
  assert.equal(d.cinema, undefined);
  const doc = publicTicket({
    ...d,
    collectionCode: "secret",
    photos: ["private"],
  });
  assert.doesNotMatch(doc.text, /secret|private|photo/);
  assert.match(doc.text, /variant: movie/);
  assert.throws(() => publicTicket({ ...d, seat: "1234567890" }));
  const r = await publish(
    env,
    async (path, method) => {
      assert.equal(method, "PUT");
      assert.equal(path, "/contents/" + doc.path);
      return { commit: { sha: "a" } };
    },
    d,
  );
  assert.equal(r.href, "https://zoranzhou.com/zh-CN/tickets/" + d.id + "/");
});
test("private binding, callback auth, replay protection, alerts and recovery", async (t) => {
  const env = studio(),
    calls = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.redirect, "manual");
    const method = url.split("/").at(-1),
      data = JSON.parse(opts.body);
    if (method === "sendMessage") calls.push(data);
    return Response.json({
      ok: true,
      result: method === "getMe" ? { username: "bot" } : {},
    });
  });
  assert.equal(
    (
      await webhookRequest(
        new Request("https://example.org", { method: "POST" }),
        env,
        {},
      )
    ).status,
    403,
  );
  const { url } = await pair(env);
  assert.equal(new URL(url).pathname, "/Zoranblog_bot");
  const code = new URL(url).searchParams.get("start");
  const send = (id, text, update_id = 1, type = "private") =>
    receive(env, {
      update_id,
      message: { text, from: { id }, chat: { id, type } },
    });
  await send(42, "/start " + code, 1, "group");
  await send(12, "/start wrong");
  assert.equal(await owner(env), undefined);
  await send(42, "/start " + code);
  await send(12, "/start " + code);
  await send(12, "/ticket hello", 2);
  assert.equal(await owner(env), 42);
  assert.equal(calls.length, 1);
  await send(42, "/ticket movie", 3);
  await send(42, "/ticket movie", 3);
  assert.equal(
    (await env.PRIVATE.list({ prefix: "draft/" })).objects.length,
    1,
  );
  for (const s of ["异常", "异常", "正常", "正常"])
    await report(env, "site", "网页", s);
  assert.equal(calls.length, 4);
  assert.ok(calls.every((x) => x.chat_id === 42));
  assert.match(calls.at(-1).text, /已恢复/);
});
test("weekly skips empty weeks, does not overwrite and falls back to outline", async () => {
  const env = studio();
  const entries = [];
  env.INDEX = { get: async () => ({ entries, links: [] }) };
  const day = Date.parse("2026-12-27T13:00Z");
  assert.ok((await weekly(env, day)).empty);
  entries.push({
    title: "散步",
    kind: "随记",
    date: "2026-12-27",
    lang: "zh-CN",
  });
  env.AI.run = async () => {
    throw Error();
  };
  const d = await weekly(env, day);
  assert.ok(d.fallback);
  assert.equal((await weekly(env, day)).id, d.id);
  const draft = await (await env.PRIVATE.get("draft/" + d.id)).json();
  assert.match(draft.body, /散步/);
  assert.equal(draft.kind, "weekly");
});
test("publication checks include RSS only for posts", async (t) => {
  const href = "https://zoranzhou.com/zh-CN/blog/demo/";
  t.mock.method(
    globalThis,
    "fetch",
    async (url) =>
      new Response(
        String(url).endsWith(".xml")
          ? "<item><link>" + href + "</link></item>"
          : "<html>",
        { headers: { "content-type": "text/html" } },
      ),
  );
  assert.match(await verify({ href, path: "src/content/blog/demo.md" }), /RSS/);
  await assert.rejects(
    verify({ href: href + "x", path: "src/content/blog/demo.md" }),
  );
  await assert.rejects(verify({ href: "https://example.org/" }));
  assert.doesNotMatch(
    await verify({ href, path: "src/content/tickets/ticket-1.md" }),
    /RSS/,
  );
});
