import { types, ticketInputs } from "./ticket-form.mjs";
import { unified } from "unified";
import parse from "remark-parse";
import gfm from "remark-gfm";
import html from "remark-rehype";
import sanitize from "rehype-sanitize";
import stringify from "rehype-stringify";
import { parseGpx } from "../../src/lib/routes/gpx.ts";
import {
  day,
  fingerprint,
  publicTrack,
  readPublicTrack,
  kinds,
} from "../../src/lib/routes/phone.ts";
const markdown = unified()
  .use(parse)
  .use(gfm)
  .use(html)
  .use(sanitize)
  .use(stringify);
const $ = (s) => document.querySelector(s),
  main = $("#main"),
  status = $("#status");
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const now = () => new Date(Date.now() + 28800000).toISOString().slice(0, 10);
const stamp = (s) =>
  new Date(s).toLocaleString("zh-CN", {
    timeZone: "Asia/Hong_Kong",
    dateStyle: "medium",
    timeStyle: "short",
  });
const uuid = () => crypto.randomUUID();
let timer,
  leave,
  version = 0;
function msg(s) {
  clearTimeout(timer);
  status.textContent = s;
  timer = setTimeout(() => (status.textContent = ""), 5600);
}
async function run(fn, button) {
  if (button?.disabled) return;
  if (button) button.disabled = true;
  try {
    return await fn();
  } catch (e) {
    msg(e.message);
  } finally {
    if (button) button.disabled = false;
  }
}
async function api(op, data = {}) {
  const binary = data instanceof Blob;
  const r = await fetch("/api/" + op, {
    method: "POST",
    headers: {
      "X-Studio": "1",
      "Content-Type": binary ? "image/jpeg" : "application/json",
    },
    body: binary ? data : JSON.stringify(data),
  });
  if (r.status === 401)
    throw Error("登录已过期。请先复制未保存的内容，再刷新登录。");
  if (r.status === 403) throw Error("权限校验未通过，请从工作室首页重新登录。");
  const result = await r.json();
  if (!r.ok) throw Error(result.error || "请求失败，请重试。");
  return result;
}
const link = (href, title, desc = "") =>
  '<a class="line" href="' +
  esc(href) +
  '"><span>' +
  esc(title) +
  (desc ? "<small>" + esc(desc) + "</small>" : "") +
  "</span></a>";
const menu = (links) =>
  '<div class="menu">' + links.map((pair) => link(...pair)).join("") + "</div>";
const input = (label, name, value = "", type = "text", extra = "", labelId) =>
  "<label>" +
  (labelId
    ? '<span id="' + labelId + '">' + esc(label) + "</span>"
    : esc(label)) +
  (type === "area"
    ? '<textarea name="' +
      name +
      '" ' +
      extra +
      ">" +
      esc(value) +
      "</textarea>"
    : '<input name="' +
      name +
      '" type="' +
      type +
      '" value="' +
      esc(value) +
      '" ' +
      extra +
      ">") +
  "</label>";
const select = (label, name, v, options) =>
  "<label>" +
  label +
  '<select name="' +
  name +
  '">' +
  Object.entries(options)
    .map(
      ([id, t]) =>
        '<option value="' +
        esc(id) +
        '" ' +
        (v === id ? "selected" : "") +
        ">" +
        esc(t) +
        "</option>",
    )
    .join("") +
  "</select></label>";
const pair = (a, b) => '<div class="pair">' + a + b + "</div>";
const title = (t) => "<h1>" + esc(t) + "</h1>";
const formData = (f) => Object.fromEntries(new FormData(f));
const bind = (s, fn) => {
  $(s).onclick = (e) => {
    e.preventDefault();
    run(fn, e.currentTarget);
  };
};
function show(s, v) {
  if (v !== version) return false;
  main.innerHTML = s;
  window.scrollTo(0, 0);
  return true;
}
const recoveryPrefix = "studio:recovery:";
function recovery(id) {
  try {
    return JSON.parse(localStorage.getItem(recoveryPrefix + id));
  } catch {
    return null;
  }
}
function localDrafts() {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(recoveryPrefix))
      .map((k) => recovery(k.slice(recoveryPrefix.length)))
      .filter((x) => x?.draft?.id)
      .sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}
async function home(v) {
  const pending = localDrafts();
  show(
    title("今天想记录什么？") +
      (pending.length
        ? "<h2>本机待同步</h2>" +
          pending
            .map(({ draft, at }) =>
              link(
                "#resume/" + draft.id,
                draft.title || "未命名草稿",
                stamp(at),
              ),
            )
            .join("")
        : "") +
      '<section id="overview"></section>' +
      link("#writing", "AI 写作", "记一句灵感、整理周记素材、连接 AI") +
      menu([
        ["#new/blog", "写博客"],
        ["#new/note", "写随记"],
        ["#new/weekly", "写周记"],
        ["#new/travel", "旅行攻略"],
        ["#posts", "管理文章与随记"],
        ["#history", "发布与撤回"],
      ]) +
      '<h2>私密草稿</h2><section id="drafts">正在读取…</section><h2>生活</h2>' +
      menu([
        ["#photo", "摄影"],
        ["#track", "足迹"],
        ["#ticket", "录入票根"],
        ["#automation", "自动化与通知"],
        ["#books", "书架"],
        ["#games", "游戏"],
        ["#settings", "介绍与近况"],
        ["#writing", "灵感与周记素材"],
      ]) +
      "<h2>其他入口</h2>" +
      menu([
        ["https://app.pagescms.org/", "随记与票根"],
        ["https://zorancomment.xyz/ui", "评论管理"],
        [
          "https://github.com/zoran-sid/zoranzhou.com/actions/workflows/sync-douban.yml",
          "豆瓣同步",
        ],
        ["https://zoranzhou.com/zh-CN/media/", "影视与游戏"],
      ]),
    v,
  );
  api("automation")
    .then(({ tasks, pending }) => {
      if (version !== v) return;
      const issues = tasks.filter(
        (t) => t.status === "异常" || t.status === "待核实",
      );
      $("#overview").innerHTML =
        (pending ? link("#history", pending + " 项发布待验证") : "") +
        issues
          .map((t) => link("#automation", t.name + " · " + t.status, t.info))
          .join("");
    })
    .catch(() => {
      if (version === v)
        $("#overview").innerHTML = link("#automation", "暂时无法读取任务状态");
    });
  const data = await api("drafts");
  if (version === v)
    $("#drafts").innerHTML =
      data.map((d) => link("#draft/" + d.id, d.title, stamp(d.at))).join("") ||
      '<p class="muted">写作时自动保存，只有你能看到。</p>';
}
async function compress(file) {
  const image = new Image(),
    url = URL.createObjectURL(file);
  image.src = url;
  try {
    await image.decode();
    const scale = Math.min(1, 2560 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.88));
    if (!jpeg) throw Error("照片转换失败，请改用 JPEG。");
    return jpeg;
  } finally {
    URL.revokeObjectURL(url);
  }
}
const kindsText = {
  note: "随记",
  ticket: "票根",
  blog: "博客",
  weekly: "周记",
  travel: "旅行攻略",
  settings: "介绍与近况",
  books: "书架",
  games: "游戏",
};
const langs = { "zh-CN": "中文", en: "English" };
const labels = {
  headline: "首页主标题 · 接在 Zoran 后面",
  home: "首页副标题",
  about: "关于我 · 简介",
  now: "近况 · 此刻",
};
function fields(d) {
  if (d.kind === "ticket") return ticketForm(d);
  if (d.kind === "settings")
    return Object.keys(langs)
      .map(
        (lang) =>
          "<h2>" +
          langs[lang] +
          "</h2>" +
          Object.keys(labels)
            .map((k) =>
              input(
                labels[k],
                lang + k,
                d.copy[lang][k] ??
                  (k === "headline"
                    ? "makes visual essays on technology and everyday life."
                    : ""),
                "area",
                'required maxlength="1000"',
              ),
            )
            .join(""),
      )
      .join("");
  if (d.row) {
    const b = d.kind === "books",
      r = d.row;
    return (
      input(b ? "书名" : "游戏名", "name", r.name, "text", "required") +
      (b
        ? input("作者", "author", r.author) +
          input("英文书名", "nameEn", r.nameEn)
        : "") +
      pair(
        input(
          b ? "首版年份" : "发行年份",
          "year",
          r.year,
          "text",
          'inputmode="numeric"',
        ),
        select("我的评分", "rating", r.rating || "", {
          "": "未评分",
          1: "1 / 5",
          2: "2 / 5",
          3: "3 / 5",
          4: "4 / 5",
          5: "5 / 5",
        }),
      ) +
      select("状态", "status", r.status || (b ? "read" : "completed"), {
        ...(b
          ? { read: "读完", reading: "在读", "want-to-read": "想读" }
          : { completed: "玩过", playing: "在玩", "want-to-play": "想玩" }),
        "on-hold": "暂停",
        dropped: "放下",
      }) +
      input("详情网址", "url", r.url, "url") +
      input("封面网址", "poster", r.poster, "url")
    );
  }
  return (
    input("标题", "title", d.title, "text", 'required maxlength="140"') +
    pair(
      input("日期", "date", d.date, "date", "required"),
      select(
        "语言",
        "lang",
        d.lang,
        d.path ? { [d.lang]: langs[d.lang] } : langs,
      ),
    ) +
    (d.kind === "note"
      ? input("时间 · 香港", "clock", d.clock, "time", "required")
      : "") +
    input(
      "正文 · Markdown",
      "body",
      d.body,
      "area",
      'required maxlength="200000" placeholder="从这里开始写…"',
    ) +
    '<label>添加配图 · 上传前压缩并去除定位<input type="file" id="images" multiple accept="image/*"></label><div id="thumbnails" class="actions"></div>' +
    input("摘要", "description", d.description, "area", 'maxlength="500"') +
    input("标签 · 用逗号隔开", "tags", d.tags) +
    (d.path
      ? "<small>原文件 " + esc(d.path) + "</small>"
      : input(
          "网址末尾 · 可修改",
          "slug",
          d.slug,
          "text",
          'required pattern="[a-z0-9][a-z0-9\\-]{2,79}" autocapitalize="off"',
        ))
  );
}
function read(d, form) {
  const f = formData(form);
  if (d.kind === "ticket")
    return {
      kind: d.kind,
      id: d.id,
      ...f,
      ...(d.monthDay && !f.date && f.type === "movie"
        ? { monthDay: d.monthDay }
        : {}),
    };
  if (d.kind === "settings") {
    const copy = structuredClone(d.copy);
    for (const l in langs) for (const k in labels) copy[l][k] = f[l + k];
    return { ...d, copy };
  }
  if (d.row) return { ...d, row: f };
  return { ...d, ...f };
}
function preview(d) {
  if (d.kind === "ticket") return ticketPreview(d);
  if (d.copy)
    return Object.keys(langs)
      .map(
        (l) =>
          title(langs[l]) +
          Object.keys(labels)
            .map(
              (k) =>
                "<h2>" + labels[k] + "</h2><p>" + esc(d.copy[l][k]) + "</p>",
            )
            .join(""),
      )
      .join("");
  if (d.row)
    return (
      title(d.row.name) +
      "<p>" +
      [
        d.row.author,
        d.row.year,
        d.row.status,
        d.row.rating && d.row.rating + "/5",
        d.row.url,
        d.row.poster,
      ]
        .filter(Boolean)
        .map(esc)
        .join("<br>") +
      "</p>"
    );
  const tree = markdown.runSync(markdown.parse(d.body));
  const safe = markdown
    .stringify(tree)
    .replaceAll("<a ", '<a target="_blank" rel="noopener noreferrer" ')
    .replace(/src="\/(?!asset\/|\/)/g, 'src="https://zoranzhou.com/');
  return (
    "<small>" +
    esc(d.date) +
    " · " +
    langs[d.lang] +
    " · " +
    kindsText[d.kind] +
    "及 RSS</small>" +
    title(d.title) +
    safe
  );
}
function edit(d, etag, v, recovered = false) {
  const key = recoveryPrefix + d.id;
  const local = recovery(d.id);
  if (local && !recovered) {
    if (
      !show(
        title("发现未同步的修改") +
          link("#resume/" + d.id, "继续本机版本", stamp(local.at)) +
          '<button id="cloudOnly">放弃本机修改，读取云端</button>',
        v,
      )
    )
      return;
    bind("#cloudOnly", () => {
      if (confirm("确认删除这份本机修改？")) {
        localStorage.removeItem(key);
        edit(d, etag, v);
      }
    });
    return;
  }
  const ticket = d.kind === "ticket";
  const publishLabel = ticket ? "发布票根" : "预览并发布";
  if (
    !show(
      title(kindsText[d.kind]) +
        '<small id="saved">仅自己可见</small><form id="editor"><div id="fields">' +
        fields(d) +
        '</div><article hidden></article><div class="bar"><button type="button" id="save">存草稿</button><button type="button" id="preview">预览</button><button class="primary" type="' +
        (ticket ? "button" : "submit") +
        '" id="publish">' +
        publishLabel +
        '</button></div></form><details id="versions" hidden><summary>历史版本</summary><section></section></details><button id="discard" class="danger">删除草稿</button>',
      v,
    )
  )
    return;
  const form = $("#editor"),
    saved = $("#saved"),
    article = $("article"),
    box = $("#fields");
  let dirty = false,
    persisted = etag && ticket ? JSON.stringify(read(d, form)) : null,
    publishing = false,
    saving = Promise.resolve(),
    timeout,
    uploading = false,
    finished = false;
  const currentHash = () =>
    location.hash === "#resume/" + d.id ||
    location.hash === "#draft/" + d.id ||
    (version === v && !navigating);
  let navigating = false;
  const writing = ["blog", "note", "travel", "weekly"].includes(d.kind);
  const versions = $("#versions");
  if (writing) {
    versions.hidden = false;
    versions.ontoggle = () =>
      run(async () => {
        if (!versions.open) return;
        const list = await api("versions", { id: d.id });
        const pane = versions.querySelector("section");
        pane.innerHTML =
          list
            .map(
              (item) =>
                '<button type="button" data-slot="' +
                esc(item.slot) +
                '">' +
                stamp(item.at) +
                " · 恢复为副本</button>",
            )
            .join("<br>") ||
          "<small>修改已保存的草稿后，每十分钟保留一个版本。</small>";
        for (const button of pane.querySelectorAll("button"))
          button.onclick = () =>
            run(async () => {
              await save();
              const result = await api("restoreVersion", {
                id: d.id,
                slot: button.dataset.slot,
              });
              location.hash = "draft/" + result.id;
            }, button);
      });
  }
  let snapshot = local?.token;
  function clearLocal() {
    try {
      if (snapshot && recovery(d.id)?.token === snapshot)
        localStorage.removeItem(key);
    } catch {}
  }
  function remember() {
    if (!writing) return false;
    try {
      const token = uuid();
      localStorage.setItem(
        key,
        JSON.stringify({ token, draft: read(d, form), etag, at: Date.now() }),
      );
      snapshot = token;
      if (currentHash() && location.hash !== "#resume/" + d.id)
        window.history.replaceState(null, "", "#resume/" + d.id);
      return true;
    } catch {
      return false;
    }
  }
  function save() {
    clearTimeout(timeout);
    saving = saving
      .catch(() => {})
      .then(async () => {
        if (!dirty || finished) return;
        const draft = read(d, form);
        dirty = false;
        saved.textContent = "正在保存…";
        try {
          etag = (await api("save", { draft, etag })).etag;
          if (ticket) persisted = JSON.stringify(draft);
          if (dirty) {
            remember();
            return;
          }
          clearLocal();
          if (writing && currentHash() && location.hash !== "#draft/" + d.id)
            window.history.replaceState(null, "", "#draft/" + d.id);
          saved.textContent = "已私密保存 · " + new Date().toLocaleTimeString();
        } catch (e) {
          dirty = true;
          saved.textContent =
            (remember() ? "已保存在本机 · " : "云端未保存 · ") +
            (e instanceof TypeError ? "网络连接失败，联网后重试" : e.message);
          throw e;
        }
      });
    return saving;
  }
  function changed() {
    dirty = true;
    saved.textContent = remember() ? "已保存在本机 · 待同步" : "待保存";
    clearTimeout(timeout);
    timeout = setTimeout(() => run(save), 1100);
  }
  form.oninput = changed;
  if (ticket) {
    const cache = { ...d };
    form.elements.namedItem("type").onchange = () => {
      Object.assign(cache, formData(form));
      $("#ticketDetails").innerHTML = detailInputs(cache);
      $("#ticketTitle").textContent = cache.type === "movie" ? "片名" : "名称";
      $("#ticketLocation").textContent =
        cache.type === "movie" ? "城市" : "地点";
      changed();
    };
  }
  if (d.fallback) saved.textContent = "已保存素材提纲，请补充正文。";
  const flush = () => {
    if (document.hidden && dirty) run(save);
  };
  const retry = () => {
    if (dirty && !finished) run(save);
  };
  window.addEventListener("online", retry);
  if (recovered) {
    changed();
    saved.textContent = "已恢复本机修改 · 待同步";
  }
  document.addEventListener("visibilitychange", flush);
  leave = async () => {
    if (publishing && !finished) throw Error("正在发布，请稍候。");
    if (uploading) throw Error("请等待图片完成上传。");
    navigating = true;
    try {
      if (!finished) await save();
    } finally {
      navigating = false;
    }
    if (dirty && !finished) throw Error("还有修改待保存。");
    window.removeEventListener("online", retry);
    document.removeEventListener("visibilitychange", flush);
  };
  bind("#save", async () => {
    dirty = true;
    await save();
    if (!dirty) msg("草稿已保存");
  });
  bind("#preview", () => {
    if (article.hidden) {
      if (uploading) throw Error("请等待配图保存。");
      if (!form.reportValidity()) return;
      article.innerHTML = preview(read(d, form));
      if (dirty) run(save);
    }
    box.hidden = !box.hidden;
    article.hidden = !box.hidden;
    $("#preview").textContent = box.hidden ? "继续编辑" : "预览";
    $("#publish").textContent =
      box.hidden && !ticket ? "确认发布" : publishLabel;
    window.scrollTo(0, 0);
  });
  if ($("#images"))
    $("#images").onchange = () =>
      run(async () => {
        const files = [...$("#images").files];
        uploading = true;
        try {
          const body = form.elements.body;
          for (const [i, f] of files.entries()) {
            msg("正在保存私密配图 " + (i + 1) + " / " + files.length);
            const { src } = await api("image", await compress(f));
            body.setRangeText(
              "\n\n![](" + src + ")\n\n",
              body.selectionStart,
              body.selectionStart,
              "end",
            );
            changed();
          }
          await save();
          msg("图片已插入正文，可在预览里查看。");
        } finally {
          uploading = false;
        }
      });
  bind("#discard", async () => {
    if (uploading || !confirm("删除这份私密草稿？")) return;
    clearTimeout(timeout);
    await saving.catch(() => {});
    if (etag) await api("discard", { id: d.id, etag });
    clearLocal();
    finished = true;
    location.hash = "";
  });
  async function submit() {
    if (publishing || finished || !form.reportValidity()) return;
    if (uploading) throw Error("图片仍在上传。");
    if (!ticket && !box.hidden) {
      $("#preview").click();
      msg("请核对预览，再点发布。");
      return;
    }
    if (
      !ticket &&
      !confirm(
        "确认将这份内容和引用的配图公开到博客？文章会进入公开 Git 历史及 RSS。",
      )
    )
      return;
    publishing = true;
    form.inert = true;
    $("#discard").disabled = true;
    try {
      if (!ticket || persisted !== JSON.stringify(read(d, form))) dirty = true;
      await save();
      msg("正在发布…");
      await api("publish", { id: d.id, etag, confirm: true });
      clearLocal();
      finished = true;
      msg("已提交，正在部署。");
      location.hash = "history";
    } finally {
      publishing = false;
      form.inert = false;
      $("#discard").disabled = false;
    }
  }
  if (ticket) bind("#publish", submit);
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!ticket) run(submit, e.submitter);
  };
}
async function history(v) {
  const [data, backup] = await Promise.all([api("history"), api("backup")]);
  const undone = new Set(data.map((r) => r.undone));
  if (
    !show(
      title("发布记录") +
        '<p class="muted">手机摄影与足迹备份 · ' +
        (backup.last ? stamp(backup.last) : "等待首次运行") +
        '</p><button id="backup">立即备份</button>' +
        '<p class="muted">文章提交后需等待网站构建。回退会产生新提交，原提交仍在公开历史中。</p>' +
        data
          .map(
            (r) =>
              '<section class="line"><span>' +
              esc(r.message) +
              "<time>" +
              stamp(r.at) +
              "</time>" +
              (r.href
                ? '<a target="_blank" rel="noopener" href="' +
                  esc(r.href) +
                  '">打开网页 ↗</a>'
                : "") +
              (r.sha
                ? '<div class="actions"><a href="https://github.com/zoran-sid/zoranzhou.com/commit/' +
                  r.sha +
                  '">查看提交 ↗</a><button data-check="' +
                  r.sha +
                  '" data-entry="' +
                  esc(r.id) +
                  '">部署状态</button>' +
                  (!r.undone && !undone.has(r.id)
                    ? '<button class="danger" data-undo="' +
                      r.id +
                      '">回退</button>'
                    : "") +
                  "</div>"
                : "") +
              "</span></section>",
          )
          .join("") +
        (data.length ? "" : "<p>还没有通过工作室发布的内容。</p>"),
      v,
    )
  )
    return;
  bind("#backup", async () => {
    await api("backupNow");
    await history(v);
  });
  main.querySelectorAll("[data-undo]").forEach(
    (b) =>
      (b.onclick = () =>
        run(async () => {
          if (
            !confirm(
              "确认撤回这次更改？新建文章会下架，编辑过的文件会恢复上一版本。",
            )
          )
            return;
          await api("undo", { id: b.dataset.undo, confirm: true });
          await history(v);
        }, b)),
  );
  main.querySelectorAll("[data-check]").forEach((b, i) => {
    b.onclick = () =>
      run(async () => {
        const { state } = await api("checks", {
          sha: b.dataset.check,
          id: b.dataset.entry,
        });
        b.textContent =
          {
            success: "部署成功",
            published: "票根已上线",
            checking: "核对票根中",
            skipped: "已跳过",
            failure: "构建失败",
            cancelled: "已取消",
            queued: "等待构建",
            unknown: "尚无部署结果",
            in_progress: "正在部署",
          }[state] || state;
      }, b);
    if (!i) {
      const poll = (count) => {
        if (v !== version || !b.isConnected) return;
        b.click();
        if (count > 0)
          setTimeout(() => {
            if (
              [
                "正在部署",
                "等待构建",
                "部署状态",
                "核对票根中",
                "尚无部署结果",
              ].includes(b.textContent)
            )
              poll(count - 1);
          }, 15000);
      };
      poll(24);
    }
  });
}
function plot(track) {
  const r = readPublicTrack(track);
  const bounds = r.points.reduce(
    (b, p) => [
      Math.min(b[0], p.lng),
      Math.min(b[1], p.lat),
      Math.max(b[2], p.lng),
      Math.max(b[3], p.lat),
    ],
    [180, 90, -180, -90],
  );
  const [x, y, X, Y] = bounds,
    cos = Math.cos(((Y + y) * Math.PI) / 360),
    scale = Math.min(316 / ((X - x) * cos || 1e-10), 174 / (Y - y || 1e-10));
  const path = r.segments
    .map((segment) =>
      segment
        .map(
          (p, i) =>
            (i ? "L" : "M") +
            (170 + (p.lng - (x + X) / 2) * cos * scale).toFixed(1) +
            " " +
            (100 - (p.lat - (y + Y) / 2) * scale).toFixed(1),
        )
        .join(" "),
    )
    .join(" ");
  return (
    '<svg viewBox="0 0 340 200" aria-label="公开轨迹"><path d="' +
    path +
    '" stroke="currentColor" stroke-width="2" fill="none"/></svg><p>公开路段 ' +
    (r.distanceMeters / 1000).toFixed(2) +
    " 公里</p>"
  );
}
async function media(type, id, v) {
  const photo = type === "photo",
    name = photo ? "摄影" : "足迹";
  if (!id) {
    const data = await api("media", { type });
    if (
      !show(
        title(name) +
          '<p class="muted">这里管理手机上传的作品。撤下后可从本页恢复。</p>' +
          (photo
            ? '<label>从相册选一张照片<input id="photo" type="file" accept="image/*"></label><div id="photoPreview"></div>'
            : link("#track/new", "导入 GPX 文件")) +
          data
            .map(
              (i) =>
                '<a class="line" href="#' +
                type +
                "/" +
                i.id +
                '">' +
                (photo
                  ? '<img loading="lazy" width="58" height="58" alt="" src="/file/' +
                    i.id +
                    '">'
                  : "") +
                "<span>" +
                esc(i.title || "摄影作品") +
                "<small>" +
                esc(i.date || stamp(i.uploaded)) +
                " " +
                esc(i.location) +
                "</small></span>" +
                (i.withdrawn ? "已撤下" : "编辑") +
                "</a>",
            )
            .join(""),
        v,
      )
    )
      return;
    if (photo)
      $("#photo").onchange = (e) =>
        run(async () => {
          const file = e.target.files[0],
            area = $("#photoPreview");
          area.innerHTML = "";
          if (!file) return;
          const blob = await compress(file);
          if (e.target.files[0] !== file || version !== v) return;
          const url = URL.createObjectURL(blob);
          area.innerHTML =
            '<img class="big" src="' +
            url +
            '" alt="照片预览"><button class="primary" id="publishPhoto">发布这张照片</button>';
          bind("#publishPhoto", async () => {
            if (!confirm("确认公开预览中的照片？")) return;
            const result = await api("photo", blob);
            URL.revokeObjectURL(url);
            location.hash = "photo/" + result.id;
          });
        });
    return;
  }
  const fresh = id === "new" && !photo;
  const file = fresh ? {} : await api("details", { id });
  const d = file.summary || file;
  if (
    !show(
      title((fresh ? "导入" : "管理") + name) +
        (fresh
          ? '<label>选择运动 App 导出的 GPX 文件<input id="gpx" type="file"></label>' +
            select("隐藏起终点附近", "radius", "300", {
              300: "各 300 米",
              500: "各 500 米",
              1000: "各 1 公里",
              0: "公开完整轨迹",
            })
          : "") +
        '<div id="visual">' +
        (fresh
          ? ""
          : photo
            ? '<img class="big" alt="摄影预览" src="/file/' + id + '">'
            : plot(file.track)) +
        '</div><form id="media">' +
        (file.withdrawn
          ? "<p>已撤下，原内容保存在私有备份中。</p>"
          : input(
              "标题",
              "title",
              d.title,
              "text",
              'maxlength="70" ' + (photo ? "" : "required"),
            ) +
            input("地点", "location", d.location, "text", 'maxlength="50"') +
            input("日期", "date", d.date, "date", photo ? "" : "required") +
            (photo
              ? input("说明", "caption", d.caption, "area", 'maxlength="140"')
              : select(
                  "运动",
                  "kind",
                  d.kind || "run",
                  Object.fromEntries(
                    Object.entries(kinds).map(([id, value]) => [id, value[0]]),
                  ),
                ) +
                input(
                  "手记",
                  "story",
                  file.story,
                  "area",
                  'maxlength="2000"',
                ))) +
        '<div class="actions"><button id="change" class="primary">' +
        (fresh ? "发布足迹" : file.withdrawn ? "恢复公开" : "保存修改") +
        "</button>" +
        (fresh
          ? ""
          : '<a href="/file/' +
            id +
            '" download="' +
            id +
            (photo ? ".jpg" : ".json") +
            '">下载备份</a>' +
            (file.withdrawn
              ? ""
              : '<button type="button" class="danger" id="remove">撤下</button>')) +
        "</div></form>",
      v,
    )
  )
    return;
  const form = $("#media");
  let raw, track;
  if (fresh) {
    form.hidden = true;
    const preview = () => {
      form.hidden = true;
      track = null;
      $("#visual").textContent = "";
      if (!raw) return;
      track = publicTrack(raw, Number($("[name=radius]").value));
      $("#visual").innerHTML =
        plot(track) + "<p>请核对起终点和路段，避免暴露住址。</p>";
      form.hidden = false;
    };
    $("[name=radius]").onchange = () => run(preview);
    $("#gpx").onchange = (e) =>
      run(async () => {
        const f = e.target.files[0];
        raw = null;
        preview();
        if (!f) return;
        if (!/\.gpx$/i.test(f.name) || f.size > 25 * 1024 * 1024)
          throw Error("请选择不超过 25 MB 的 GPX。");
        const xml = await f.text();
        if (
          /<!DOCTYPE|<!ENTITY/i.test(xml) ||
          new DOMParser().parseFromString(xml, "application/xml")
            .documentElement.localName !== "gpx"
        )
          throw Error("文件格式错误。");
        const route = parseGpx(xml),
          hash = await fingerprint(route);
        if (version !== v || e.target.files[0] !== f) return;
        if (LEGACY_IDS.includes(hash)) throw Error("这条路线已在历史足迹中。");
        id = hash;
        raw = route;
        form.elements.date.value = raw.startedAt ? day(raw.startedAt) : "";
        form.elements.title.value = raw.name || "";
        form.elements.kind.value = /hike|trail|徒步/i.test(f.name)
          ? "hike"
          : /ride|bike|骑行/i.test(f.name)
            ? "ride"
            : "run";
        preview();
      });
  }
  const change = async (action) => {
    if (
      !confirm(
        action === "remove"
          ? "确认撤下？旧链接可能暂时仍有缓存。"
          : "确认将这些内容公开到博客？",
      )
    )
      return;
    await api("change", {
      id,
      action,
      track,
      sha: file.sha,
      version: file.version,
      ...formData(form),
      confirm: true,
    });
    msg("已完成，公开页可能需要一分钟刷新。");
    location.hash = type;
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    run(
      () => change(fresh ? "create" : file.withdrawn ? "restore" : "edit"),
      e.submitter,
    );
  };
  if ($("#remove")) bind("#remove", () => change("remove"));
}
async function route() {
  if (leave) {
    const prior = leave;
    await prior();
    if (leave !== prior) return;
    leave = null;
  }
  const v = ++version;
  const [page, arg] = location.hash.slice(1).split("/");
  show("<p>正在读取…</p>", v);
  const id = uuid();
  if (!page) return home(v);
  if (page === "automation") return automation(v);
  if (page === "ticket") return ticketStart(v);
  if (page === "new" && arg === "ticket")
    return edit(
      { kind: "ticket", type: "movie", id, date: now(), title: "", body: "" },
      null,
      v,
    );
  if (page === "writing") return writing(v);
  if (page === "history") return history(v);
  if (page === "track" || page === "photo") return media(page, arg, v);
  if (page === "new" && ["blog", "note", "travel", "weekly"].includes(arg)) {
    const weekly = arg === "weekly";
    const next = weekly
      ? 1 +
        (await api("load")).filter(
          (f) => /\/weekly-.*\.md$/i.test(f) && !f.endsWith(".en.md"),
        ).length
      : 0;
    return edit(
      {
        kind: arg,
        clock:
          arg === "note"
            ? new Date(Date.now() + 28800000).toISOString().slice(11, 16)
            : undefined,
        id,
        lang: "zh-CN",
        date: now(),
        title: weekly ? "周记 #" + next : "",
        slug: arg + "-" + now() + "-" + id.slice(0, 6),
        tags: weekly ? "周记" : "",
        body: "",
      },
      null,
      v,
    );
  }
  if (page === "resume") {
    const local = recovery(arg);
    if (!local) {
      location.replace("#draft/" + arg);
      return;
    }
    const { draft, etag } = local;
    // A fresh ID keeps a conflicting edit independent from the cloud version.
    let remote;
    try {
      remote = await api("draft", { id: arg });
    } catch (e) {
      if (etag && !e.message.includes("草稿已删除")) {
        edit(draft, etag, v, true);
        return;
      }
    }
    if (version !== v) return;
    if (remote && JSON.stringify(remote.draft) === JSON.stringify(draft)) {
      localStorage.removeItem(recoveryPrefix + arg);
      return edit(remote.draft, remote.etag, v);
    }
    if ((remote?.etag || null) !== (etag || null)) {
      if (
        !show(
          title("云端版本已变动") +
            '<p>本机文字可以另存为私密草稿，原稿保留。</p><button id="fork">另存本机版本</button>' +
            link("#", "回到工作室"),
          v,
        )
      )
        return;
      bind("#fork", async () => {
        const copy = { ...draft, id: uuid() };
        await api("save", { draft: copy });
        localStorage.removeItem(recoveryPrefix + arg);
        location.replace("#draft/" + copy.id);
      });
      return;
    }
    return edit(draft, etag, v, true);
  }
  if (page === "draft") {
    const { draft, etag } = await api("draft", { id: arg });
    return edit(draft, etag, v);
  }
  if (page === "settings")
    return edit(
      {
        kind: page,
        id,
        title: "介绍与近况",
        ...(await api("load", { kind: page })),
      },
      null,
      v,
    );
  if (page === "posts") {
    if (arg)
      return edit(
        { id, ...(await api("load", { path: decodeURIComponent(arg) })) },
        null,
        v,
      );
    const posts = await api("posts");
    if (
      !show(
        title("管理文章与随记") +
          input("搜索标题、语言或文件名", "filter", "", "search") +
          '<section id="postList"></section>',
        v,
      )
    )
      return;
    const filter = $('[name="filter"]');
    const renderPosts = () => {
      const term = filter.value.trim().toLowerCase();
      $("#postList").innerHTML =
        posts
          .filter((p) =>
            [p.title, p.path, p.lang, langs[p.lang]]
              .join(" ")
              .toLowerCase()
              .includes(term),
          )
          .map((p) =>
            link(
              p.editable
                ? "#posts/" + encodeURIComponent(p.path)
                : "https://github.com/zoran-sid/zoranzhou.com/blob/main/" +
                    p.path.split("/").map(encodeURIComponent).join("/"),
              p.title,
              [
                p.date,
                langs[p.lang],
                p.empty && "缺少正文",
                p.unpaired && "缺少译文",
                !p.editable && "GitHub 查看",
              ]
                .filter(Boolean)
                .join(" · "),
            ),
          )
          .join("") || "<p>没有找到匹配的内容。</p>";
    };
    filter.oninput = renderPosts;
    renderPosts();
    return;
  }
  if (page === "books" || page === "games") {
    const { rows, sha } = await api("load", { kind: page });
    if (arg) {
      const index = arg === "new" ? -1 : Number(arg);
      return edit(
        { kind: page, sha, id, index, row: rows[index] || {} },
        null,
        v,
      );
    }
    return show(
      title(kindsText[page]) +
        link("#" + page + "/new", "手动添加") +
        rows
          .map((row, i) =>
            link("#" + page + "/" + i, row.name, row.author || row.year),
          )
          .join(""),
      v,
    );
  }
  location.hash = "";
}
const go = () =>
  run(async () => {
    try {
      await route();
    } catch (e) {
      if (!leave)
        main.innerHTML =
          "<p>" + esc(e.message) + "</p>" + link("#", "返回工作室");
      else throw e;
    }
  });
window.addEventListener("hashchange", go);
window.addEventListener("pageshow", (event) => {
  if (event.persisted) location.reload();
});
bind("#exit", async () => {
  if (leave) await leave();
  await api("logout");
  location.replace("/");
});
go();

async function writing(v) {
  if (
    !show(
      title("AI 写作") +
        input(
          "灵感箱 · 私密保存",
          "idea",
          "",
          "area",
          'maxlength="4000" placeholder="可以用键盘上的麦克风，说说今天哪件事值得写下来。"',
        ) +
        '<button class="primary" id="capture">记下来</button><section id="ideas"></section>' +
        '<h2>周记素材</h2><section id="brief">正在整理近七天的记录…</section>' +
        '<h2>连接写作助手</h2><p>在支持远程 MCP 的 AI 客户端中添加以下地址。登录 GitHub 后，核对客户端和返回地址，选择「允许写作」。</p><code id="endpoint">https://admin.zoranzhou.com/mcp</code> <button id="copyEndpoint">复制地址</button>' +
        '<p class="muted">连接后可在对话里说「帮我从这周的记录里挑一个故事，先问我一个问题」。AI 能读写灵感和草稿，公开发布需要你在这里预览确认。</p><section id="connections"></section>',
      v,
    )
  )
    return;
  const box = $("#ideas"),
    area = $('[name="idea"]'),
    briefBox = $("#brief"),
    connections = $("#connections");
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      msg("已复制");
    } catch {
      window.prompt("请长按复制", text);
    }
  };
  const ideaKey = "studio:idea";
  try {
    area.value = localStorage.getItem(ideaKey) || "";
  } catch {}
  area.oninput = () => {
    try {
      localStorage.setItem(ideaKey, area.value);
    } catch {
      msg("本机空间不足，请及时保存灵感。");
    }
  };
  bind("#copyEndpoint", () => copy($("#endpoint").textContent));
  async function ideas(offset = 0) {
    const { items, next } = await api("ideas", { offset });
    box.innerHTML =
      (items
        .map(
          (x) =>
            '<div class="line"><span>' +
            esc(x.text) +
            "<small>" +
            esc(stamp(x.at)) +
            '</small></span><button data-remove="' +
            esc(x.id) +
            '" class="danger">删除</button></div>',
        )
        .join("") ||
        '<p class="muted">用手机或 AI 记下的灵感会出现在这里。</p>') +
      (offset ? '<button id="newer">上一页</button>' : "") +
      (next ? '<button id="older">下一页</button>' : "");
    for (const b of box.querySelectorAll("[data-remove]"))
      b.onclick = () =>
        run(async () => {
          if (!confirm("删除这条私人灵感？")) return;
          await api("deleteIdea", { id: b.dataset.remove, confirm: true });
          await ideas();
        }, b);
    if (v !== version) return;
    if (next) bind("#older", () => ideas(next));
    if (offset) bind("#newer", () => ideas(offset - 8));
  }
  bind("#capture", async () => {
    const text = area.value.trim();
    if (!text) throw Error("先写一句话。");
    await api("idea", { text });
    if (area.value.trim() === text) {
      area.value = "";
      try {
        localStorage.removeItem(ideaKey);
      } catch {}
    }
    msg("已保存到灵感箱");
    await ideas();
  });
  async function clients() {
    const rows = await api("clients");
    connections.innerHTML =
      rows
        .map(
          (x) =>
            '<div class="line"><span>' +
            esc(x.name) +
            "<small>" +
            esc(x.host) +
            '</small></span><button data-revoke="' +
            esc(x.id) +
            '" class="danger">断开</button></div>',
        )
        .join("") || "<small>暂未连接 AI。</small>";
    for (const b of connections.querySelectorAll("[data-revoke]"))
      b.onclick = () =>
        run(async () => {
          if (!confirm("撤销这个客户端的写作权限？")) return;
          await api("revoke", { id: b.dataset.revoke, confirm: true });
          b.closest(".line").remove();
          msg("已撤销，请在客户端移除旧连接。");
        }, b);
  }
  async function loadBrief() {
    const b = await api("brief");
    if (v !== version) return;
    const lines = b.items.map((x) =>
      [
        x.date,
        x.kind,
        x.title,
        x.status,
        x.rating && x.rating + "/5",
        x.dateSource,
        x.url,
      ]
        .filter(Boolean)
        .join(" · "),
    );
    const links = b.leads.map(
      (x) => x.date + " " + x.publisher + " " + x.title + " " + x.url,
    );
    const prompt = [
      "帮我准备《" +
        b.suggestedTitle +
        "》。先选一个最值得写的细节，问我一个具体问题，等我回答再写 Markdown 草稿。",
      b.guide,
      "香港时间 " + b.start + " 至 " + b.end,
      "公开记录",
      ...lines,
      "待核实的外部选题",
      ...links,
      b.previous
        ? "上一篇的语气参考 " + b.previous.excerpt + " " + b.previous.url
        : "",
    ].join("\n");
    briefBox.innerHTML =
      "<small>" +
      esc(
        b.start +
          " 至 " +
          b.end +
          " · 站内 " +
          b.total +
          " 条 · 索引更新于 " +
          stamp(b.at),
      ) +
      "</small>" +
      (b.unavailable.length
        ? '<p class="muted">暂缺 ' + esc(b.unavailable.join("、")) + "</p>"
        : "") +
      (lines.length
        ? b.items
            .slice(0, 5)
            .map(
              (x) =>
                '<div class="line"><span>' +
                esc(x.title) +
                "</span><small>" +
                esc(x.kind + " · " + x.date.slice(5)) +
                "</small></div>",
            )
            .join("")
        : "<p>近七天暂无公开记录，可以从灵感箱里挑一件事写。</p>") +
      '<details><summary>查看将要复制的内容</summary><textarea readonly rows="10">' +
      esc(prompt) +
      '</textarea></details><p class="muted">没有连接 MCP 时，可复制到手机里的 AI。仅含公开素材和写作提示，不含灵感与草稿。</p><button id="copyBrief" class="primary">复制写作素材</button>　<a href="#new/weekly">写周记</a>';
    bind("#copyBrief", () => copy(prompt));
  }
  await Promise.all([
    ideas(),
    clients(),
    loadBrief().catch((e) => {
      briefBox.textContent = e.message;
    }),
  ]);
}

function detailInputs(d) {
  return Object.entries(ticketInputs(d.type))
    .map(([k, label]) => input(label, k, d[k], "text", 'maxlength="90"'))
    .join("");
}
function ticketForm(d) {
  return (
    '<p class="muted">请核对识别结果。不要填写订单、证件或取票码。所有填写的字段都会公开。</p>' +
    (d.monthDay && !d.date
      ? "<p>票面日期为 " + esc(d.monthDay) + "，请选择完整的观影日期。</p>"
      : "") +
    input(
      d.type === "movie" ? "片名" : "名称",
      "title",
      d.title,
      "text",
      'required maxlength="140"',
      "ticketTitle",
    ) +
    pair(
      select("票根类型", "type", d.type, types),
      input("日期", "date", d.date, "date", "required"),
    ) +
    input(
      d.type === "movie" ? "城市" : "地点",
      "location",
      d.location,
      "text",
      'maxlength="100"',
      "ticketLocation",
    ) +
    '<div class="details" id="ticketDetails">' +
    detailInputs(d) +
    "</div>" +
    input("手记", "body", d.body, "area", 'maxlength="5000"')
  );
}
function ticketPreview(d) {
  const info = Object.entries(ticketInputs(d.type))
    .filter(([k]) => d[k])
    .map(
      ([k, label]) =>
        "<div><small>" + esc(label) + "</small>" + esc(d[k]) + "</div>",
    )
    .join("");
  return (
    '<section class="proof"><small>' +
    esc(types[d.type]) +
    " · " +
    esc(d.date) +
    "</small>" +
    title(d.title) +
    "<p>" +
    esc(d.location) +
    '</p><div class="details">' +
    info +
    "</div></section><p>" +
    esc(d.body).replaceAll("\n", "<br>") +
    "</p>"
  );
}
function ticketStart(v) {
  if (
    !show(
      title("收一张票根") +
        "<p>选择一张票根照片，识别后再核对。截图会交给 Cloudflare AI 处理，工作室只保存提取出的文字。请先遮住姓名、证件及二维码。</p>" +
        '<label>选择票根截图<input type="file" id="ticketPhoto" accept="image/*"></label><button class="primary" id="recognize">识别并存草稿</button>' +
        link("#new/ticket", "手动填写") +
        link(
          "#automation",
          "从 Telegram 录入",
          "绑定后直接私聊发送照片，或输入 /ticket 加票面文字。",
        ),
      v,
    )
  )
    return;
  bind("#recognize", async () => {
    const file = $("#ticketPhoto").files[0];
    if (!file) throw Error("请先选一张截图。");
    msg("正在识别票根…");
    const result = await api("scan", await compress(file));
    if (v === version) location.hash = "draft/" + result.id;
  });
}
async function automation(v, data) {
  const { paired, tasks, pending } = data || (await api("automation"));
  const errors = tasks.filter((t) => t.status === "异常").length;
  const rows = tasks
    .sort((a, b) => Number(b.status === "异常") - Number(a.status === "异常"))
    .map((t) => {
      const text =
        "<span>" +
        esc(t.name) +
        "<small>" +
        esc(t.info) +
        "</small>" +
        (t.at ? "<time>" + stamp(t.at) + "</time>" : "") +
        '</span><b class="' +
        (t.status === "异常" ? "warn" : "state") +
        '">' +
        esc(t.status) +
        "</b>";
      return t.url
        ? '<a class="line" rel="noopener" target="_blank" href="' +
            esc(t.url) +
            '">' +
            text +
            "</a>"
        : '<div class="line">' + text + "</div>";
    })
    .join("");
  if (
    !show(
      title("自动化") +
        '<p class="muted">' +
        (errors
          ? errors + " 项需要处理"
          : tasks.length
            ? "暂未发现异常"
            : "尚未巡检") +
        " · " +
        pending +
        " 项等待部署验证</p>" +
        '<div class="actions"><button class="primary" id="inspect">立即巡检</button><a href="#history">发布与备份 ›</a></div>' +
        "<h2>Telegram</h2><p>" +
        (paired
          ? "已绑定私人聊天。仅在确认故障时主动提醒，任务恢复后不再发消息。"
          : "绑定你的私人聊天，接收故障提醒。") +
        "</p>" +
        '<div class="actions">' +
        (paired
          ? '<button id="testBot">测试推送</button><button id="unlink" class="danger">解除绑定</button>'
          : '<button id="pair">生成一次性绑定链接</button>') +
        '</div><div id="pairLink"></div>' +
        '<p class="muted">直接发票根照片或 /ticket 加文字，发 /idea 加一句话记录灵感。图片由 Cloudflare AI 识别，发送前请遮住个人资料。</p>' +
        '<h2>周记</h2><p>香港时间每周日 21:00 整理公开记录并生成私密草稿。绑定 Telegram 后，每周收到一条汇总、灵感摘录和选题。</p><button id="weekly">整理近七天</button>' +
        '<h2>任务记录</h2><p class="muted">每小时检查同步与网站，每五分钟核对待部署记录。点工作流可在 GitHub 查看详情或重跑。</p>' +
        (rows || "<p>点击「立即巡检」获取首次结果。</p>") +
        link(
          "#track/new",
          "导入 Apple Watch 轨迹",
          "从 iPhone 选择导出的 GPX 文件，默认隐藏起终点各 300 米。",
        ),
      v,
    )
  )
    return;
  bind("#inspect", async () => automation(v, await api("inspect")));
  if (paired) {
    bind("#testBot", async () => {
      await api("notify");
      msg("已发送测试通知。");
    });
    bind("#unlink", async () => {
      if (confirm("停止向当前聊天推送消息并解除绑定？")) {
        await api("disconnect", { confirm: true });
        await automation(v);
      }
    });
  } else
    bind("#pair", async () => {
      const { url } = await api("pair");
      if (v === version)
        $("#pairLink").innerHTML =
          '<a class="primary" rel="noreferrer" href="' +
          esc(url) +
          '">打开 Telegram 并点「开始」</a><p class="muted">链接十分钟内仅限本人使用。返回后请刷新状态。</p><button id="refresh">刷新状态</button>';
      if (v === version) bind("#refresh", () => automation(v));
    });
  bind("#weekly", async () => {
    msg("正在整理素材…");
    const r = await api("weekly");
    if (r.finished) return msg("今天的自动草稿已经发布或删除。");
    if (r.empty) return msg("这七天暂时没有新素材。");
    if (v === version) location.hash = "draft/" + r.id;
  });
}
