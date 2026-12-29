import { pair, disconnect, notify } from "./telegram.mjs";
import {
  job,
  panel,
  inspect,
  deployments,
  schedule,
  watch,
  checkRun,
  isTicket,
  verify,
} from "./automation.mjs";
import { recognize } from "./ticket.mjs";
import { weekly } from "./week.mjs";
import { identify, repository } from "./github.mjs";
import { cataloguePosts, loadContent, publish, undo } from "./content.mjs";
import {
  check,
  list,
  details,
  catalogue,
  changeMedia,
  addPhoto,
  jpeg,
  uid,
} from "./media.mjs";
import { origin, saveDraft, call } from "./writing.mjs";
import { consent } from "./mcp.mjs";
const nonce = () => crypto.randomUUID();
const cookie = (name, v, age) =>
  "__Host-" +
  name +
  "=" +
  v +
  "; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age=" +
  age;
const redirect = (url, c) =>
  new Response(null, {
    status: 303,
    headers: { Location: new URL(url, origin).href, "Set-Cookie": c },
  });
function loginError(reason, status = 403) {
  return new Response(
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"><title>重新登录</title><main class="signin"><h1>登录未完成</h1><p>' +
      reason +
      '</p><a class="primary" href="/login">重新使用 GitHub 登录</a></main></html>',
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy":
    "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'; img-src 'self' blob: data: https://e5d9f02.webp.fi https://zoranzhou.com; connect-src 'self'; frame-src 'none'",
};
const draftKey = (id) => {
  check(uid.test(id));
  return "draft/" + id;
};
async function record(env, data) {
  const id = nonce(),
    entry = { ...data, id, at: new Date().toISOString() };
  await env.PRIVATE.put("history/" + id, JSON.stringify(entry), {
    customMetadata: {
      entry: JSON.stringify({
        ...entry,
        message: Array.from(entry.message).slice(0, 90).join(""),
      }),
    },
  });
  if (entry.sha) await watch(env, entry);
}
async function api(request, env, session) {
  const url = new URL(request.url),
    op = url.pathname.slice(5);
  const vault = env.PRIVATE;
  if (op === "logout") {
    await vault.delete("session/" + session);
    return Response.json(
      {},
      { headers: { "Set-Cookie": cookie("login", "", 0) } },
    );
  }
  if (op === "scan") {
    const { blob } = await jpeg(request);
    check(blob.size <= 4500000, "截图过大，请先裁切。");
    const draft = await recognize(
      env,
      "",
      new Uint8Array(await blob.arrayBuffer()),
    );
    await saveDraft(vault, draft);
    return { id: draft.id };
  }
  if (op === "image") {
    const { blob } = await jpeg(request),
      id = nonce();
    await vault.put("assets/" + id, blob, {
      httpMetadata: { contentType: "image/jpeg" },
    });
    return { src: "/asset/" + id + ".jpg" };
  }
  if (op === "photo") {
    const id = await addPhoto(env, request);
    await record(env, { message: "发布摄影作品", media: id });
    return { id };
  }
  const d = await request.json();
  switch (op) {
    case "automation":
      return panel(env);
    case "inspect":
      await job(env, "inspection", "手动巡检", inspect);
      await deployments(env, repository, true);
      return panel(env);
    case "pair":
      return pair(env);
    case "disconnect":
      check(d.confirm === true);
      await disconnect(env);
      return {};
    case "notify":
      check(
        await notify(
          env,
          "Zoran Studio 测试通知。\n" + origin + "/#automation",
        ),
        "请先绑定 Telegram。",
      );
      return {};
    case "weekly":
      return job(env, "weekly", "周记草稿", weekly);
    case "backup":
      return { last: await (await vault.get("backup/last"))?.text() };
    case "backupNow":
      await job(env, "backup", "摄影与足迹备份", backup);
      return {};
    case "drafts":
      return (await list(vault, "draft/"))
        .map((f) => ({
          id: f.key.slice(6),
          title: f.customMetadata.title,
          at: f.uploaded,
        }))
        .sort((a, b) => b.at - a.at);
    case "draft": {
      const file = await vault.get(draftKey(d.id));
      check(file, "草稿已删除。");
      return { draft: await file.json(), etag: file.etag };
    }
    case "versions": {
      check(uid.test(d.id));
      return (await list(vault, "versions/" + d.id + "/"))
        .sort((a, b) => b.uploaded - a.uploaded)
        .slice(0, 12)
        .map((f) => ({ slot: f.key.split("/").pop(), at: f.uploaded }));
    }
    case "restoreVersion": {
      check(uid.test(d.id) && /^\d+$/.test(d.slot));
      const file = await vault.get("versions/" + d.id + "/" + d.slot);
      check(file, "该版本已过期。");
      const copy = await file.json();
      copy.id = nonce();
      await saveDraft(vault, copy);
      return { id: copy.id };
    }
    case "save":
      return saveDraft(vault, d.draft, d.etag);
    case "brief":
      return call(env, "writing_brief", d);
    case "ideas":
      return call(env, "list_ideas", d);
    case "idea":
      return call(env, "capture_idea", d);
    case "deleteIdea":
      check(uid.test(d.id) && d.confirm === true);
      await vault.delete("idea/" + d.id);
      return {};
    case "clients":
      return (await env.OAUTH_PROVIDER.listUserGrants(env.OWNER)).items.map(
        ({ id, metadata }) => ({
          id,
          name: metadata.name,
          host: metadata.host,
        }),
      );
    case "revoke":
      check(
        d.confirm === true &&
          (await env.OAUTH_PROVIDER.listUserGrants(env.OWNER)).items.some(
            (x) => x.id === d.id,
          ),
      );
      await env.OAUTH_PROVIDER.revokeGrant(d.id, env.OWNER);
      return {};
    case "discard": {
      const key = draftKey(d.id),
        f = await vault.get(key);
      check(f && f.etag === d.etag, "请重新读取草稿。");
      await vault.delete(key);
      return {};
    }
    case "posts": {
      const items = await cataloguePosts(env, await repository(env));
      return items
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((item) => ({
          ...item,
          unpaired:
            item.translationKey &&
            !items.some(
              (other) =>
                other.translationKey === item.translationKey &&
                other.lang !== item.lang,
            ),
        }));
    }
    case "load":
      return loadContent(await repository(env), d);
    case "publish": {
      check(d.confirm === true);
      const key = draftKey(d.id),
        file = await vault.get(key);
      check(file && file.etag === d.etag, "请先保存并检查最新草稿。");
      const draft = await file.json();
      const result = await publish(env, await repository(env), draft);
      await record(env, result);
      if ((await vault.head(key))?.etag === file.etag) await vault.delete(key);
      return result;
    }
    case "undo": {
      check(d.confirm === true && uid.test(d.id));
      const old = await (await vault.get("history/" + d.id))?.json();
      check(old?.sha && !old.undone);
      const result = await undo(await repository(env), old);
      await record(env, { ...result, undone: d.id });
      return result;
    }
    case "history":
      return (await list(vault, "history/"))
        .map((f) => JSON.parse(f.customMetadata.entry))
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 60);
    case "checks": {
      check(/^[a-f0-9]{40}$/.test(d.sha));
      const entry =
        uid.test(d.id) && (await (await vault.get("history/" + d.id))?.json());
      const ticket = entry?.sha === d.sha && isTicket(entry);
      if (ticket && (await verify(entry).catch(() => null)))
        return { state: "published" };
      const git = await repository(env);
      const state = await checkRun(git, d.sha);
      if (
        ticket &&
        ["success", "skipped", "stale", "neutral", "cancelled"].includes(state)
      )
        return { state: "checking" };
      return { state };
    }
    case "media":
      return catalogue(env, d.type);
    case "details":
      return details(env, d.id, false);
    case "change": {
      check(d.confirm === true);
      await changeMedia(env, d);
      await record(env, {
        message:
          { create: "发布", edit: "编辑", remove: "撤下", restore: "恢复" }[
            d.action
          ] +
          (d.id.startsWith("route-") ? "足迹" : "摄影作品") +
          " " +
          (d.title || "").slice(0, 70),
        media: d.id,
      });
      return {};
    }
    default:
      throw Error("未知操作。");
  }
}
async function handle(request, env) {
  const u = new URL(request.url),
    path = u.pathname;
  if (u.origin !== origin) return new Response(null, { status: 404 });
  const get = (name) =>
    request.headers
      .get("Cookie")
      ?.split(/;\s*/)
      .find((v) => v.startsWith("__Host-" + name + "="))
      ?.split("=")[1];
  const session = get("login");
  const active =
    uid.test(session) &&
    Number(await (await env.PRIVATE.get("session/" + session))?.text()) >
      Date.now();
  const connecting = path === "/authorize" && !active;
  if ((path === "/login" || connecting) && request.method === "GET") {
    const state = nonce();
    if (connecting) {
      if (u.search.length > 6000 || !u.searchParams.has("client_id"))
        return new Response(null, { status: 422 });
      await env.OAUTH_KV.put("resume:" + state, "/authorize" + u.search, {
        expirationTtl: 600,
      });
    }
    const open = u.searchParams.get("open");
    if (
      !connecting &&
      (["writing", "history", "automation", "ticket", "track/new"].includes(
        open,
      ) ||
        (open?.startsWith("draft/") && uid.test(open.slice(6))) ||
        (open?.startsWith("resume/") && uid.test(open.slice(7))))
    )
      await env.OAUTH_KV.put("resume:" + state, "/#" + open, {
        expirationTtl: 600,
      });
    return redirect(
      "https://github.com/login/oauth/authorize?" +
        new URLSearchParams({
          client_id: env.CLIENT_ID,
          redirect_uri: origin + "/callback",
          state,
        }),
      cookie("state", state, 600),
    );
  }
  if (path === "/callback" && request.method === "GET") {
    const state = u.searchParams.get("state");
    const code = u.searchParams.get("code");
    if (!uid.test(state) || state !== get("state") || !code)
      return loginError("授权链接已失效，请在同一个浏览器完成登录。");
    try {
      if (!(await identify(env, code, origin + "/callback")))
        return loginError("请确认已使用 zoran-sid 账号授权。");
    } catch (e) {
      return loginError(
        e.message === "identity"
          ? "GitHub 账号验证失败，请稍后重试。"
          : "无法连接 GitHub 授权服务，请稍后重试。",
        502,
      );
    }
    const id = nonce(),
      age = 7 * 86400;
    try {
      await env.PRIVATE.put("session/" + id, String(Date.now() + age * 1000));
    } catch {
      return loginError("暂时无法保存登录状态。请稍后重试。", 503);
    }
    const resume = await env.OAUTH_KV.get("resume:" + state).catch(() => null);
    return redirect(resume || "/", cookie("login", id, age));
  }
  if (path === "/authorize") {
    if (!active)
      return loginError("登录已过期，请回到 AI 客户端重新连接。", 401);
    try {
      return await consent(request, env);
    } catch {
      return loginError(
        "连接请求已过期或格式不正确，请回到 AI 客户端重新连接。",
        422,
      );
    }
  }
  const asset = (name) => env.ASSETS.fetch(new Request(origin + name));
  if (
    path === "/return.js" ||
    path === "/style.css" ||
    path === "/icon.svg" ||
    path === "/manifest.webmanifest"
  )
    return asset(path);
  if (!active)
    return path === "/"
      ? asset("/signin")
      : Response.json({ error: "请重新登录。" }, { status: 401 });
  if (path.startsWith("/api/")) {
    if (
      request.method !== "POST" ||
      request.headers.get("Origin") !== origin ||
      request.headers.get("X-Studio") !== "1"
    )
      return new Response(null, { status: 403 });
    const result = await api(request, env, session);
    return result instanceof Response ? result : Response.json(result);
  }
  if (request.method !== "GET") return new Response(null, { status: 405 });
  if (/^\/asset\/[a-f0-9-]{36}\.jpg$/.test(path)) {
    const img = await env.PRIVATE.get("assets/" + path.slice(7, -4));
    return new Response(img?.body, {
      status: img ? 200 : 404,
      headers: { "Content-Type": "image/jpeg" },
    });
  }
  if (path.startsWith("/file/")) return details(env, path.slice(6), true);
  return path === "/" || path === "/app.js" || path === "/manifest.webmanifest"
    ? asset(path)
    : new Response(null, { status: 404 });
}
export async function backup(env) {
  for (const prefix of ["photography/v1/", "journeys/v1/"]) {
    const files = await list(env.MEDIA, prefix);
    const previous = new Map(
      (await list(env.PRIVATE, "backup/" + prefix)).map((item) => [
        item.key,
        item,
      ]),
    );
    for (const item of files) {
      if (item.customMetadata?.withdrawn) continue;
      const to = "backup/" + item.key;
      const before = previous.get(to);
      if (
        before?.etag === item.etag &&
        before?.customMetadata?.version === item.customMetadata?.version
      )
        continue;
      const file = await env.MEDIA.get(item.key);
      if (file && !file.customMetadata?.withdrawn)
        await env.PRIVATE.put(to, file.body, {
          customMetadata: file.customMetadata,
          httpMetadata: file.httpMetadata,
        });
    }
  }
  for (const f of await list(env.PRIVATE, "session/"))
    if (Date.now() - f.uploaded.getTime() > 7 * 86400000)
      await env.PRIVATE.delete(f.key);
  await env.PRIVATE.put("backup/last", new Date().toISOString());
}
export default {
  async fetch(request, env) {
    let response;
    try {
      response = await handle(request, env);
    } catch (e) {
      response = Response.json(
        {
          error: /[\u4e00-\u9fa5]/.test(e.message)
            ? e.message
            : "操作未完成，请检查网络和登录状态。",
        },
        { status: 400 },
      );
    }
    if (
      response.status === 400 &&
      !new URL(request.url).pathname.startsWith("/api/")
    )
      response = loginError("页面暂时无法打开，请重新登录。", 500);
    const out = new Response(response.body, response);
    if (out.headers.get("content-type") === "application/json")
      out.headers.set("Content-Type", "application/json; charset=utf-8");
    for (const [key, value] of Object.entries(headers))
      out.headers.set(key, value);
    if (new URL(request.url).pathname === "/authorize") {
      // Native POST forms need the same-origin Origin header for CSRF checks.
      out.headers.set("Referrer-Policy", "same-origin");
      out.headers.set("Content-Type", "text/html; charset=utf-8");
      out.headers.set(
        "Content-Security-Policy",
        headers["Content-Security-Policy"].replace("form-action 'self';", ""),
      );
    }
    return out;
  },
  scheduled(event, env, ctx) {
    ctx.waitUntil(schedule(event, env, backup));
  },
};
