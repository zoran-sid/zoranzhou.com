import test from "node:test";
import assert from "node:assert/strict";
import { recognize, publicTicket } from "./ticket.mjs";
import { publish } from "./content.mjs";
import { pair, owner, receive, webhookRequest } from "./telegram.mjs";
import { weekly } from "./week.mjs";
import { deployments, inspect, report, verify, watch } from "./automation.mjs";
import worker from "./worker.mjs";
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
          dateText: "2026年4月16日",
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
  assert.throws(() => publicTicket({ ...d, seat: "1234 5678 9012 34" }));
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
test("movie passes keep sequel, city, cinema, seats and format separate and never guess a missing year", async () => {
  const env = studio();
  env.AI.run = async () => ({
    response: JSON.stringify({
      type: "movie",
      title: "误杀 2 2D 中文",
      date: "2023-12-18",
      dateText: "12月18日",
      location: "合肥天鹅湖万达广场店",
      seat: "6排8座,6排7座",
      startTime: "15:00",
    }),
  });
  const image = new Uint8Array([255, 216]);
  const partial = await recognize(env, "", image);
  assert.equal(partial.date, "");
  assert.equal(partial.monthDay, "12-18");
  assert.throws(() => publicTicket(partial), /日期/);
  const d = await recognize(env, "2021", image);
  assert.equal(d.title, "误杀2");
  assert.equal(d.screeningFormat, "2D");
  assert.equal(d.language, "中文");
  assert.equal(d.cinema, "合肥天鹅湖万达广场店");
  assert.equal(d.location, "");
  assert.equal(d.seat, "6排8座、6排7座");
  assert.equal(d.date, "2021-12-18");
  assert.doesNotMatch(publicTicket(d).text, /dateText|monthDay/);
});
test("a Telegram movie draft can be edited, saved and reopened without overwriting a newer version", async (t) => {
  const env = studio();
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ ok: true, result: {} }),
  );
  await env.PRIVATE.put("telegram/owner", JSON.stringify({ chat: 42 }));
  await receive(env, {
    update_id: 1,
    message: {
      from: { id: 42 },
      chat: { id: 42, type: "private" },
      text: "/ticket 电影 | 沙丘 2 IMAX2D 英文 | 2024-03-08 | 六安万达广场店",
    },
  });
  const sid = crypto.randomUUID(),
    origin = "https://admin.zoranzhou.com";
  await env.PRIVATE.put("session/" + sid, String(Date.now() + 60000));
  const api = async (op, data) =>
    (
      await worker.fetch(
        new Request(origin + "/api/" + op, {
          method: "POST",
          headers: {
            Origin: origin,
            "X-Studio": "1",
            Cookie: "__Host-login=" + sid,
          },
          body: JSON.stringify(data),
        }),
        env,
      )
    ).json();
  const [{ id }] = await api("drafts", {});
  const original = await api("draft", { id });
  assert.equal(original.draft.title, "沙丘2");
  assert.equal(original.draft.cinema, "六安万达广场店");
  assert.equal(original.draft.screeningFormat, "IMAX 2D");
  assert.equal(original.draft.language, "英文");
  original.draft.seat = "9排18座";
  const saved = await api("save", original);
  assert.ok(saved.etag);
  assert.match((await api("save", original)).error, /修改/);
  const reopened = await api("draft", { id });
  assert.equal(reopened.etag, saved.etag);
  assert.match(publicTicket(reopened.draft).text, /9排18座/);
});
test("private binding, callback auth, replay protection, alerts and silent recovery", async (t) => {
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
  for (const s of ["异常", "待核实", "异常", "正常", "正常"])
    await report(env, "site", "网页", s);
  assert.equal(calls.length, 3);
  assert.ok(calls.every((x) => x.chat_id === 42));
  assert.match(calls.at(-1).text, /网页异常/);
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
test("inspection keeps unreadable GitHub states local, alerts once per failure and stays silent on success", async (t) => {
  const env = studio(),
    messages = [];
  await env.PRIVATE.put("telegram/owner", JSON.stringify({ chat: 42 }));
  await env.PRIVATE.put("backup/last", new Date().toISOString());
  let state = "offline";
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url).endsWith("/sendMessage"))
      messages.push(JSON.parse(options.body).text);
    if (url.includes("api.telegram.org"))
      return Response.json({
        ok: true,
        result: { url: "https://admin.zoranzhou.com/telegram" },
      });
    if (url.includes("zoranzhou.com/zh-CN")) return new Response("<item>");
    if (state === "offline") return new Response(null, { status: 503 });
    const run = {
      name: "Cloudflare Pages",
      status: "completed",
      conclusion: url.includes("writing.yml") ? state : "success",
      updated_at: new Date().toISOString(),
    };
    return Response.json({ check_runs: [run], workflow_runs: [run] });
  });
  for (const value of [
    "offline",
    "success",
    "skipped",
    "cancelled",
    "failure",
    "offline",
    "failure",
    "success",
  ]) {
    state = value;
    await inspect(env);
  }
  assert.equal(messages.length, 1);
  assert.match(messages[0], /周记素材异常/);
});

test("deployment checks stay quiet on missing results, successes, and a single failed verification", async (t) => {
  const env = studio(),
    messages = [];
  await env.PRIVATE.put("telegram/owner", JSON.stringify({ chat: 42 }));
  const entry = {
    sha: "demo",
    message: "测试",
    at: new Date(Date.now() - 3600000).toISOString(),
  };
  let state,
    available = false;
  const connect = async () => async () => ({
    check_runs: state ? [{ name: "Cloudflare Pages", conclusion: state }] : [],
  });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url).endsWith("/sendMessage")) {
      messages.push(JSON.parse(options.body).text);
      return Response.json({ ok: true });
    }
    return new Response("", {
      status: available ? 200 : 503,
      headers: { "content-type": "text/html" },
    });
  });
  for (state of [undefined, "skipped", "cancelled", "success"]) {
    await watch(env, entry);
    await deployments(env, connect);
    assert.equal(!!(await env.PRIVATE.get("deploy/demo")), state === undefined);
  }
  await watch(env, { ...entry, href: "https://zoranzhou.com/zh-CN/" });
  await deployments(env, connect);
  assert.ok(await env.PRIVATE.get("deploy/demo"));
  available = true;
  await deployments(env, connect);
  assert.equal(messages.length, 0);
  state = "failure";
  await watch(env, entry);
  await deployments(env, connect);
  await report(env, "pages", "主站部署", "异常", "failure");
  assert.equal(messages.length, 1);
  assert.match(messages[0], /主站部署异常/);
});
test("scheduled digest includes recent ideas once, outside the AI input", async (t) => {
  const { weeklyDigest } = await import("./automation.mjs");
  const env = studio(),
    messages = [];
  await env.PRIVATE.put("telegram/owner", JSON.stringify({ chat: 123 }));
  await env.PRIVATE.put("idea/a", "雨天的天桥");
  const time = Date.now(),
    date = new Date(time + 28800000).toISOString().slice(0, 10);
  env.INDEX = {
    get: async () => ({
      entries: [{ title: "读书", kind: "随记", date, lang: "zh-CN" }],
      links: [],
    }),
  };
  let prompt = "";
  env.AI.run = async (_, input) => {
    prompt = JSON.stringify(input);
    return { response: "看了一本书。" };
  };
  t.mock.method(globalThis, "fetch", async (_, options) => {
    messages.push(JSON.parse(options.body).text);
    return Response.json({ ok: true });
  });
  await weeklyDigest(env, time);
  await weeklyDigest(env, time);
  assert.equal(messages.length, 1);
  assert.match(messages[0], /雨天的天桥/);
  assert.match(messages[0], /#draft/);
  assert.doesNotMatch(prompt, /雨天的天桥/);
});

test("a previous writing version restores to an independent draft", async () => {
  const env = studio(),
    sid = crypto.randomUUID(),
    origin = "https://admin.zoranzhou.com";
  await env.PRIVATE.put("session/" + sid, String(Date.now() + 60000));
  const api = async (op, data) =>
    (
      await worker.fetch(
        new Request(origin + "/api/" + op, {
          method: "POST",
          headers: {
            Origin: origin,
            "X-Studio": "1",
            Cookie: "__Host-login=" + sid,
          },
          body: JSON.stringify(data),
        }),
        env,
      )
    ).json();
  const id = crypto.randomUUID(),
    draft = { id, kind: "blog", title: "第一稿", body: "初稿" };
  const { etag } = await api("save", { draft });
  await api("save", { draft: { ...draft, body: "新版" }, etag });
  const [previous] = await api("versions", { id });
  const copy = await api("restoreVersion", { id, slot: previous.slot });
  assert.notEqual(copy.id, id);
  assert.equal((await api("draft", copy)).draft.body, "初稿");
  assert.equal((await api("draft", { id })).draft.body, "新版");
});
