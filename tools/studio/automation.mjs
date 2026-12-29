import { repository } from "./github.mjs";
import { list, uid } from "./media.mjs";
import { brief, origin } from "./writing.mjs";
import { notify, owner, botHealth } from "./telegram.mjs";
import { weekly } from "./week.mjs";

const dashboard = origin + "/#automation";
const flows = {
  "sync-douban": "豆瓣书影音",
  "github-activity": "GitHub 活动",
  writing: "周记素材",
  "import-routes": "仓库 GPX 导入",
};
const site = "https://zoranzhou.com";
const get = async (env, k) => (await env.PRIVATE.get(k))?.json();
const put = (env, k, value) => env.PRIVATE.put(k, JSON.stringify(value));
const time = () => new Date().toISOString();
export async function report(
  env,
  key,
  name,
  status,
  info = "",
  at = time(),
  url,
) {
  const path = "health/" + key;
  const old = await get(env, path);
  const row = { key, name, status, info, at, url };
  // Keep the incident open through unknown results and in-progress retries.
  const active = old?.alerted ?? (old?.status === "异常" && !old.pending);
  if (status === "异常" && !active) {
    row.alerted = await notify(
      env,
      name + "异常\n" + info + "\n" + dashboard,
    ).catch(() => false);
  } else if (status !== "正常") {
    row.alerted = active;
  }
  await put(env, path, row);
  return row;
}
export async function checkRun(git, sha) {
  const runs = (await git("/commits/" + sha + "/check-runs")).check_runs;
  const run = runs.find((r) => r.name === "Cloudflare Pages");
  return run?.conclusion || run?.status || "unknown";
}
// Studio creates a new UUID for each ticket. Unlike an edited page, a live
// detail page at this exact address proves the new ticket has been published.
export function isTicket(entry) {
  const id = entry.path?.match(/^src\/content\/tickets\/ticket-(.+)\.md$/)?.[1];
  return uid.test(id) && entry.href === site + "/zh-CN/tickets/" + id + "/";
}
async function read(url) {
  const r = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(10000),
    headers: { "User-Agent": "Zoran-Studio" },
  });
  if (!r.ok) throw Error("请求失败 " + r.status);
  return r;
}
export async function verify(entry) {
  if (!entry.href) return "部署完成";
  const url = new URL(entry.href);
  if (url.origin !== site) throw Error();
  const page = await read(url);
  if (!page.headers.get("content-type")?.includes("text/html")) throw Error();
  if (isTicket(entry)) {
    const html = await page.text();
    if (
      !html.includes('<link rel="canonical" href="' + url.href + '"') ||
      !html.includes('<article class="ticket-detail"')
    )
      throw Error("尚未找到对应的票根详情");
    return "票根详情已上线";
  }
  await page.body?.cancel();
  if (!/^src\/content\/(blog|essays|research)\//.test(entry.path))
    return "页面可访问";
  const rss = await (
    await read(site + "/" + url.pathname.split("/")[1] + "/rss.xml")
  ).text();
  if (!rss.includes(url.href.replace(/\/$/, ""))) throw Error("RSS 暂未收录");
  return "页面可访问，RSS 已收录";
}
export async function watch(env, entry) {
  await put(env, "deploy/" + entry.sha, entry);
}
export async function deployments(env, connect = repository, manual = false) {
  const pending = await list(env.PRIVATE, "deploy/");
  if (!pending.length) return reconcileTicket(env, manual);
  const queue = pending
    .filter(
      (file) => manual || Number(file.customMetadata?.next || 0) <= Date.now(),
    )
    .sort((a, b) => a.uploaded - b.uploaded)
    .slice(0, 5);
  let git;
  for (const file of queue) {
    const entry = await get(env, file.key);
    if (!entry) continue;
    const age = Date.now() - Date.parse(entry.at);
    const ticket = isTicket(entry);
    const live = ticket && (await verify(entry).catch(() => null));
    let state;
    if (!live) {
      git ??= await connect(env);
      state = await checkRun(git, entry.sha);
    }
    let status = "进行中",
      info = "等待 Cloudflare Pages";
    if (live) {
      status = "正常";
      info = live;
    } else if (state === "success") {
      const verified = !ticket && (await verify(entry).catch(() => null));
      if (verified) {
        info = verified;
        status = "正常";
      } else {
        info = ticket ? "票根详情尚未验证" : "页面或 RSS 尚未验证";
        if (age > 1800000 && entry.verificationFailed) status = "异常";
        else if (!entry.verificationFailed)
          await put(env, file.key, { ...entry, verificationFailed: true });
      }
    } else if (["cancelled", "skipped", "neutral", "stale"].includes(state)) {
      if (ticket) {
        status = age > 1800000 ? "待核实" : "进行中";
        info = "本次构建已跳过，等待核对票根详情";
      } else {
        status = "已跳过";
        info = state;
      }
    } else if (conclusion(state) === "异常") {
      status = "异常";
      info = "构建未完成 · " + state;
    } else if (
      !["queued", "in_progress", "pending", "waiting", "requested"].includes(
        state,
      )
    ) {
      info = "尚无部署结果";
      // Don't block newer publications behind missing check runs indefinitely.
      if (age > 1800000) status = "待核实";
    } else if (age > 1800000) {
      status = "待核实";
      info = "尚未收到构建结果";
    }
    const row = {
      name: "工作室发布",
      status,
      info: entry.message + " · " + info,
      at: time(),
      url: entry.href || origin + "/#history",
      sha: entry.sha,
    };
    await savePublication(env, row, entry.at);
    if (status === "待核实" && age < 86400000) {
      await env.PRIVATE.put(file.key, JSON.stringify(entry), {
        customMetadata: { next: String(Date.now() + 3600000) },
      });
      continue;
    }
    if (status === "进行中") continue;
    if (status === "异常") {
      if (state === "success") {
        await notify(env, "发布异常 · " + row.info + "\n" + row.url);
      } else {
        // The hourly inspection checks the same build. Share its incident.
        await report(
          env,
          "pages",
          "主站部署",
          status,
          row.info,
          row.at,
          row.url,
        );
      }
    }
    await env.PRIVATE.delete(file.key);
  }
}
// Previous versions discarded the queue item on timeout. Recheck the stored
// ticket URL even when there is no longer a deployment in the queue.
async function reconcileTicket(env, manual) {
  const key = "health/publish";
  const file = await env.PRIVATE.get(key);
  const row = await file?.json();
  if (!["异常", "待核实", "已跳过"].includes(row?.status)) return;
  if (!manual && Date.now() - Date.parse(row.at) > 86400000) return;
  const id = row.url?.split("/").at(-2);
  const entry = {
    href: row.url,
    path: "src/content/tickets/ticket-" + id + ".md",
  };
  if (!isTicket(entry)) return;
  const verified = await verify(entry).catch(() => null);
  if (!verified) return;
  const message = row.info.match(/^发布票根《.*》/)?.[0] || "发布票根";
  await env.PRIVATE.put(
    key,
    JSON.stringify({
      ...row,
      status: "正常",
      at: time(),
      info: message + " · " + verified,
    }),
    {
      onlyIf: { etagMatches: file.etag },
    },
  );
}
// An older delayed check must not replace a newer publication in the dashboard.
async function savePublication(env, row, submittedAt) {
  const key = "health/publish";
  for (let attempt = 0; attempt < 3; attempt++) {
    const file = await env.PRIVATE.get(key);
    const last = await file?.json();
    if (Date.parse(last?.submittedAt) > Date.parse(submittedAt)) return;
    const saved = await env.PRIVATE.put(
      key,
      JSON.stringify({ ...row, submittedAt }),
      {
        onlyIf: file ? { etagMatches: file.etag } : { etagDoesNotMatch: "*" },
      },
    );
    if (saved) return;
  }
  throw Error("发布记录已变动，请稍后复查。");
}
// Missing status, a cancelled run or a skipped job do not demonstrate a failure.
function conclusion(value) {
  if (value === "success") return "正常";
  return [
    "failure",
    "timed_out",
    "action_required",
    "startup_failure",
  ].includes(value)
    ? "异常"
    : "等待";
}
export async function inspect(env) {
  try {
    const git = "https://api.github.com/repos/zoran-sid/zoranzhou.com";
    const response = await read(git + "/commits/main/check-runs");
    const run = (await response.json()).check_runs.find(
      (r) => r.name === "Cloudflare Pages",
    );
    if (run) {
      const finished = run.status === "completed";
      const stale =
        !finished && Date.now() - Date.parse(run.started_at) > 1800000;
      const status = finished
        ? conclusion(run.conclusion)
        : stale
          ? "待核实"
          : "进行中";
      await report(
        env,
        "pages",
        "主站部署",
        status,
        stale ? "尚未收到构建结果" : run.conclusion || run.status,
        run.completed_at || run.started_at,
        run.html_url,
      );
    } else await report(env, "pages", "主站部署", "等待", "尚无构建记录");
  } catch {
    await report(
      env,
      "pages",
      "主站部署",
      "待核实",
      "暂时无法读取 Cloudflare Pages 状态",
    );
  }
  for (const [key, name] of Object.entries(flows)) {
    const url =
      "https://github.com/zoran-sid/zoranzhou.com/actions/workflows/" +
      key +
      ".yml";
    try {
      const response = await read(
        "https://api.github.com/repos/zoran-sid/zoranzhou.com/actions/workflows/" +
          key +
          ".yml/runs?branch=main&per_page=1",
      );
      const run = (await response.json()).workflow_runs[0];
      if (!run) {
        await report(env, key, name, "等待", "尚无运行记录", null, url);
        continue;
      }
      const ongoing = run.status !== "completed";
      const stale =
        Date.now() - Date.parse(run.updated_at) >
          (ongoing ? 2 : 38) * 3600000 &&
        (ongoing || key !== "import-routes");
      const status = stale
        ? "异常"
        : ongoing
          ? "进行中"
          : conclusion(run.conclusion);
      await report(
        env,
        key,
        name,
        status,
        stale
          ? "超过预期更新时间"
          : ongoing
            ? "正在运行"
            : run.conclusion === "success"
              ? "已完成"
              : run.conclusion,
        run.updated_at,
        run.html_url,
      );
    } catch {
      await report(
        env,
        key,
        name,
        "待核实",
        "暂时无法读取工作流状态",
        time(),
        url,
      );
    }
  }
  try {
    const rss = await (await read(site + "/zh-CN/rss.xml")).text();
    const page = await read(site + "/zh-CN/");
    await page.body?.cancel();
    if (!rss.includes("<item>")) throw Error();
    await report(env, "site", "网站与 RSS", "正常", "中文首页与订阅可访问");
  } catch {
    const old = await get(env, "health/site");
    const repeated = ["待核实", "异常"].includes(old?.status);
    await report(
      env,
      "site",
      "网站与 RSS",
      repeated ? "异常" : "待核实",
      "首页或订阅不可访问",
    );
  }
  const last = await (await env.PRIVATE.get("backup/last"))?.text();
  if (!last || Date.now() - Date.parse(last) > 36 * 3600000)
    await report(
      env,
      "backup",
      "摄影与足迹备份",
      "异常",
      "尚无近期成功备份",
      last || null,
    );
  else if (!(await get(env, "health/backup")))
    await report(env, "backup", "摄影与足迹备份", "正常", "上次备份", last);
  if (await owner(env)) {
    const issue = await (await env.PRIVATE.get("automation/bot-error"))?.text();
    const ok =
      Date.now() - Date.parse(issue) < 3600000
        ? false
        : await botHealth(env).catch(() => null);
    await report(
      env,
      "bot",
      "Telegram",
      ok === null ? "待核实" : ok ? "正常" : "异常",
      ok ? "回调已连接" : "检查机器人令牌与回调",
    );
  }
}
export async function panel(env) {
  const items = await list(env.PRIVATE, "health/");
  const tasks = await Promise.all(items.map((f) => get(env, f.key)));
  return {
    tasks: tasks.filter(Boolean),
    paired: !!(await owner(env)),
    pending: (await list(env.PRIVATE, "deploy/")).length,
  };
}
export async function job(env, key, name, fn) {
  try {
    const r = await fn(env);
    await report(
      env,
      key,
      name,
      r?.fallback ? "异常" : "正常",
      r?.fallback ? "仅生成提纲" : r?.empty ? "没有新增素材，已跳过" : "已完成",
    );
    return r;
  } catch {
    await report(env, key, name, "异常", "任务未完成，请在后台重试。");
    throw Error(name + "未完成。");
  }
}
export async function weeklyDigest(env, scheduledTime = Date.now()) {
  const end = new Date(scheduledTime + 28800000).toISOString().slice(0, 10);
  const key = "digest/" + end;
  if (await env.PRIVATE.head(key)) return { duplicate: true };
  const b = await brief(env, { end, days: 7 });
  const draft = await weekly(env, scheduledTime, b);
  if (!(await owner(env))) return draft;
  const ideas = (await list(env.PRIVATE, "idea/"))
    .filter(
      (file) =>
        file.uploaded > scheduledTime - 7 * 86400000 &&
        file.uploaded <= scheduledTime,
    )
    .sort((a, b) => b.uploaded - a.uploaded);
  const clip = (text) => String(text).replace(/\s+/g, " ").trim().slice(0, 110);
  const excerpts = await Promise.all(
    ideas
      .slice(0, 5)
      .map(async (f) =>
        clip((await (await env.PRIVATE.get(f.key))?.text()) || ""),
      ),
  );
  const counts = new Map();
  for (const row of b.items)
    counts.set(row.kind, (counts.get(row.kind) || 0) + 1);
  const lines = [
    "本周手记 · " + b.start + " 至 " + end,
    "共 " + b.total + " 条记录 · " + ideas.length + " 条灵感",
    [...counts].map(([name, n]) => name + " " + n).join(" · "),
    ...b.items.slice(0, 6).map((x) => x.date.slice(5) + "  " + clip(x.title)),
  ];
  if (ideas.length)
    lines.push("", "灵感箱", ...excerpts.filter(Boolean).map((t) => "· " + t));
  if (b.leads.length)
    lines.push(
      "",
      "延伸阅读",
      ...b.leads.slice(0, 3).map((x) => clip(x.publisher + " · " + x.title)),
    );
  if (b.items.length)
    lines.push(
      "",
      "写作线索 · 关于「" +
        clip(b.items[0].title) +
        "」，你还记得哪个没写下来的细节？",
    );
  if (draft.id)
    lines.push(
      "",
      draft.fallback ? "打开周记提纲" : "打开私密周记",
      origin + "/#draft/" + draft.id,
    );
  lines.push("全部素材 · " + origin + "/#writing");
  const claim = await env.PRIVATE.put(key, "pending", {
    onlyIf: { etagDoesNotMatch: "*" },
  });
  if (!claim) return { duplicate: true };
  try {
    if (!(await notify(env, lines.join("\n")))) throw Error("Telegram 未连接");
  } catch (error) {
    await env.PRIVATE.delete(key);
    throw error;
  }
  return draft;
}
export async function schedule(event, env, backup) {
  if (event.cron === "20 19 * * *")
    return job(env, "backup", "摄影与足迹备份", backup);
  if (event.cron === "0 13 * * SUN")
    return job(env, "weekly", "周记与 Telegram 周报", () =>
      weeklyDigest(env, event.scheduledTime),
    );
  if (event.cron === "45 * * * *") {
    if (new Date(event.scheduledTime).getUTCHours() === 19) {
      for (const file of await list(env.PRIVATE, "versions/"))
        if (Date.now() - file.uploaded.getTime() > 30 * 86400000)
          await env.PRIVATE.delete(file.key);
    }
    for (const f of await list(env.PRIVATE, "telegram/seen/"))
      if (Date.now() - f.uploaded.getTime() > 48 * 3600000)
        await env.PRIVATE.delete(f.key);
    return job(env, "inspection", "定时巡检", inspect);
  }
  try {
    await deployments(env);
    if (["异常", "待核实"].includes((await get(env, "health/checks"))?.status))
      await report(env, "checks", "部署查询", "正常", "已连接");
  } catch {
    await report(
      env,
      "checks",
      "部署查询",
      "待核实",
      "无法确认发布结果，已保留队列。",
    );
  }
}
