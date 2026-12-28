import { check } from "./media.mjs";
import { saveDraft, origin, call } from "./writing.mjs";
import { types } from "./ticket-form.mjs";
import { ticketDay } from "../../src/lib/ticket-model.ts";
import { normalizeMovie, recognize } from "./ticket.mjs";

const binding = "telegram/owner";
const webhook = origin + "/telegram";
export async function owner(env) {
  return (await (await env.PRIVATE.get(binding))?.json())?.chat;
}
async function telegram(env, method, body) {
  const label = {
    getMe: "检查机器人",
    getWebhookInfo: "查询回调",
    setWebhook: "注册回调",
    sendMessage: "发送消息",
    getFile: "读取图片",
  }[method];
  check(env.TELEGRAM_TOKEN?.trim(), "机器人令牌尚未配置。");
  let res;
  try {
    res = await fetch(
      "https://api.telegram.org/bot" + env.TELEGRAM_TOKEN.trim() + "/" + method,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        redirect: "manual",
        signal: AbortSignal.timeout(14000),
      },
    );
  } catch {
    throw Error(label + "失败，请稍后重试。");
  }
  const data = await res.json().catch(() => null);
  if (res.ok && data?.ok) return data.result;
  const reason =
    {
      401: "令牌已失效",
      404: "机器人地址无效",
      429: "操作过于频繁，稍后再试",
      403: "请求被拒绝",
      400: "请检查回调及聊天配置",
    }[res.status] || "暂时无法连接";
  throw Error(label + "失败（" + res.status + "），" + reason + "。");
}
export async function notify(env, text) {
  const chat = await owner(env);
  if (!chat) return false;
  await telegram(env, "sendMessage", {
    chat_id: chat,
    text,
    link_preview_options: { is_disabled: true },
  });
  return true;
}
export async function pair(env) {
  check(
    env.TELEGRAM_HOOK?.trim() && env.TELEGRAM_TOKEN?.trim(),
    "请先配置机器人。",
  );
  check(!(await owner(env)), "已绑定，请刷新页面。");
  const code = crypto.randomUUID();
  await env.PRIVATE.put(
    binding,
    JSON.stringify({
      code,
      expires: Date.now() + 600000,
      chat: await owner(env),
    }),
  );
  return { url: "https://t.me/Zoranblog_bot?start=" + code };
}
export async function disconnect(env) {
  await env.PRIVATE.delete(binding);
  await env.PRIVATE.delete("health/bot");
}
export async function botHealth(env) {
  const info = await telegram(env, "getWebhookInfo", {});
  return (
    info.url === webhook &&
    !(info.last_error_date * 1000 > Date.now() - 3600000)
  );
}
async function photo(env, p) {
  check(p.file_size <= 4500000);
  const file = await telegram(env, "getFile", { file_id: p.file_id });
  check(
    /^photos\/[\w-]+\.jpg$/i.test(file.file_path) && file.file_size <= 4500000,
  );
  const response = await fetch(
    "https://api.telegram.org/file/bot" +
      env.TELEGRAM_TOKEN.trim() +
      "/" +
      file.file_path,
    { redirect: "manual", signal: AbortSignal.timeout(12000) },
  );
  check(response.ok);
  const data = new Uint8Array(await response.arrayBuffer());
  check(data.length <= 4500000 && data[0] === 255 && data[1] === 216);
  return data;
}
const help =
  "发送票根照片，或输入 /ticket 电影 | 名称 | 2026-12-28 | 影院。也可以用自然语言描述。截图由 Cloudflare 识别，不附在公开票根上。\n/idea 一句话 保存私密灵感\n/status 查看自动化\n所有草稿都需要你在工作室确认。";
export async function receive(env, update) {
  const m = update?.message;
  if (
    !Number.isSafeInteger(m?.from?.id) ||
    m.from.is_bot ||
    m.chat?.type !== "private" ||
    m.chat.id !== m.from.id ||
    !Number.isSafeInteger(update.update_id)
  )
    return;
  const file = await env.PRIVATE.get(binding);
  if (!file) return;
  const state = await file.json();
  const text = (m.text || m.caption || "").trim();
  if (
    text.startsWith("/start ") &&
    state.code &&
    text.slice(7) === state.code &&
    Date.now() < state.expires
  ) {
    const saved = await env.PRIVATE.put(
      binding,
      JSON.stringify({ chat: m.from.id }),
      { onlyIf: { etagMatches: file.etag } },
    );
    if (saved) await notify(env, "已连接 Zoran Studio。\n" + help);
    return;
  }
  if (state.chat !== m.from.id || text.startsWith("/start ")) return;
  const key = "telegram/seen/" + update.update_id;
  if (!(await env.PRIVATE.put(key, "1", { onlyIf: { etagDoesNotMatch: "*" } })))
    return;
  let answer = help;
  try {
    if (text === "/status") {
      const { objects } = await env.PRIVATE.list({ prefix: "health/" });
      const rows = await Promise.all(
        objects.map(async (f) => (await env.PRIVATE.get(f.key))?.json()),
      );
      answer =
        rows
          .filter(Boolean)
          .map((r) => r.name + " · " + r.status)
          .join("\n") +
        "\n" +
        origin +
        "/#automation";
    } else if (text.startsWith("/idea ")) {
      await call(env, "capture_idea", { text: text.slice(6) });
      answer = "灵感已保存。\n" + origin + "/#writing";
    } else if (m.photo?.length || text.startsWith("/ticket ")) {
      const description = text.replace(/^\/ticket\s+/, "");
      let d;
      try {
        const image = m.photo?.length
          ? await photo(env, m.photo.at(-1))
          : undefined;
        const [name, title, date, location = ""] = description
          .split("|")
          .map((x) => x.trim());
        const type = Object.keys(types).find(
          (k) => types[k] === name || k === name,
        );
        if (!image && type && title && ticketDay(date)) {
          d = normalizeMovie({
            id: crypto.randomUUID(),
            kind: "ticket",
            type,
            title: title.slice(0, 140),
            date,
            ...(type === "movie"
              ? { cinema: location.slice(0, 90), location: "" }
              : { location: location.slice(0, 100) }),
            body: "",
          });
        } else d = await recognize(env, description, image);
      } catch {
        d = {
          kind: "ticket",
          id: crypto.randomUUID(),
          type: "other",
          title: "",
          date: "",
          body: "",
        };
      }
      await saveDraft(env.PRIVATE, d);
      answer =
        (d.title
          ? "已保存《" +
            d.title +
            "》" +
            (d.date
              ? " · " + d.date
              : d.monthDay
                ? " · " + d.monthDay + "，请补全年份。"
                : "，请补全日期。")
          : "没能完整识别，已留一份空白票根，请手动填写。") +
        "\n" +
        origin +
        "/#draft/" +
        d.id;
    }
  } catch {
    answer = "未能保存，请稍后重新发送。";
  }
  await notify(env, answer);
}
export async function webhookRequest(req, env, ctx) {
  if (
    req.method !== "POST" ||
    !env.TELEGRAM_HOOK ||
    req.headers.get("X-Telegram-Bot-Api-Secret-Token") !==
      env.TELEGRAM_HOOK.trim()
  )
    return new Response(null, { status: 403 });
  const data = await req.json().catch(() => null);
  if (data?.probe === true) {
    try {
      const me = await telegram(env, "getMe", {});
      const connected = await botHealth(env);
      return Response.json({ bot: me.username === "Zoranblog_bot", connected });
    } catch (err) {
      return Response.json({ error: err.message }, { status: 502 });
    }
  }
  ctx.waitUntil(
    receive(env, data).catch(async () =>
      env.PRIVATE.put("automation/bot-error", new Date().toISOString()),
    ),
  );
  return new Response("ok");
}
