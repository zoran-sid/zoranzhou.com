import { repository } from "./github.mjs";
import { list } from "./media.mjs";
import { origin } from "./writing.mjs";
import { notify, owner, botHealth } from "./telegram.mjs";
import { sunday } from "./week.mjs";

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
  const problem = status === "异常";
  const changed = problem
    ? old?.status !== "异常" || old?.info !== info
    : old?.status === "异常" && status === "正常";
  const row = { key, name, status, info, at, url };
  if (changed || old?.pending) {
    try {
      if (problem || status === "正常")
        await notify(
          env,
          name + (problem ? "异常" : "已恢复") + "\n" + info + "\n" + dashboard,
        );
    } catch {
      row.pending = true;
    }
  }
  await put(env, path, row);
  return row;
}
export async function checkRun(git, sha) {
  const runs = (await git("/commits/" + sha + "/check-runs")).check_runs;
  const run = runs.find((r) => r.name === "Cloudflare Pages");
  return run?.conclusion || run?.status || "queued";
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
export async function deployments(env) {
  const queue = (await list(env.PRIVATE, "deploy/"))
    .sort((a, b) => a.uploaded - b.uploaded)
    .slice(0, 5);
  if (!queue.length) return;
  const git = await repository(env);
  for (const file of queue) {
    const entry = await get(env, file.key);
    if (!entry) continue;
    const age = Date.now() - Date.parse(entry.at);
    const state = await checkRun(git, entry.sha);
    let status = "进行中",
      info = "等待 Cloudflare Pages";
    if (state === "success") {
      try {
        info = await verify(entry);
        status = "正常";
      } catch {
        info = "页面或 RSS 尚未验证";
        if (age > 1800000) status = "异常";
      }
    } else if (
      !["queued", "in_progress", "pending", "waiting", "requested"].includes(
        state,
      ) ||
      age > 1800000
    ) {
      status = "异常";
      info = age > 1800000 ? "部署等待超过 30 分钟" : "构建未完成 · " + state;
    }
    const row = {
      name: "工作室发布",
      status,
      info: entry.message + " · " + info,
      at: time(),
      url: entry.href || origin + "/#history",
      sha: entry.sha,
    };
    await put(env, "health/publish", row);
    if (status === "进行中") continue;
    await notify(
      env,
      (status === "正常" ? "已上线" : "发布异常") +
        " · " +
        row.info +
        "\n" +
        row.url,
    );
    await env.PRIVATE.delete(file.key);
  }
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
        ? run.conclusion === "success"
          ? "正常"
          : "异常"
        : stale
          ? "异常"
          : "进行中";
      await report(
        env,
        "pages",
        "主站部署",
        status,
        stale ? "超过 30 分钟" : run.conclusion || run.status,
        run.completed_at || run.started_at,
        run.html_url,
      );
    } else await report(env, "pages", "主站部署", "等待", "尚无构建记录");
  } catch {
    await report(
      env,
      "pages",
      "主站部署",
      "异常",
      "无法读取 Cloudflare Pages 状态",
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
          : run.conclusion === "success"
            ? "正常"
            : "异常";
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
      await report(env, key, name, "异常", "无法读取工作流状态", time(), url);
    }
  }
  try {
    const rss = await (await read(site + "/zh-CN/rss.xml")).text();
    const page = await read(site + "/zh-CN/");
    await page.body?.cancel();
    if (!rss.includes("<item>")) throw Error();
    await report(env, "site", "网站与 RSS", "正常", "中文首页与订阅可访问");
  } catch {
    await report(env, "site", "网站与 RSS", "异常", "首页或订阅不可访问");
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
      (await botHealth(env).catch(() => false)) &&
      !(Date.now() - Date.parse(issue) < 3600000);
    await report(
      env,
      "bot",
      "Telegram",
      ok ? "正常" : "异常",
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
export async function schedule(event, env, backup) {
  if (event.cron === "20 19 * * *")
    return job(env, "backup", "摄影与足迹备份", backup);
  if (event.cron === "0 13 * * SUN")
    return job(env, "weekly", "周记草稿", sunday);
  if (event.cron === "45 * * * *") {
    for (const f of await list(env.PRIVATE, "telegram/seen/"))
      if (Date.now() - f.uploaded.getTime() > 48 * 3600000)
        await env.PRIVATE.delete(f.key);
    return job(env, "inspection", "定时巡检", inspect);
  }
  try {
    await deployments(env);
    if ((await get(env, "health/checks"))?.status === "异常")
      await report(env, "checks", "部署查询", "正常", "已连接");
  } catch {
    await report(
      env,
      "checks",
      "部署查询",
      "异常",
      "无法确认发布结果，已保留队列。",
    );
  }
}
