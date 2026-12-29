import { brief, saveDraft, voice } from "./writing.mjs";
import { generate } from "./ticket.mjs";

const iso = (ms) => new Date(ms + 28800000).toISOString().slice(0, 10);
export async function weekly(env, now = Date.now(), material) {
  const end = iso(now),
    key = "week/" + end;
  const prior = await (await env.PRIVATE.get(key))?.json();
  if (prior?.id)
    return (await env.PRIVATE.head("draft/" + prior.id))
      ? prior
      : { finished: true };
  const b = material ?? (await brief(env, { end, days: 7 }));
  if (!b.items.length) return { empty: true };
  const rows = b.items
    .filter((x) => x.kind !== "周记")
    .slice(0, 35)
    .map(({ date, title, kind, excerpt, status, dateSource }) => ({
      date,
      title,
      kind,
      excerpt,
      status,
      dateSource,
    }));
  if (!rows.length) return { empty: true };
  const prompt =
    voice +
    "\n根据下面最近七天的公开记录拟一篇简短中文周记。只输出正文，不加标题，不做总结。日期是记录时间，不能把上传推断为经历。不要生成链接、图片或 HTML。\n" +
    JSON.stringify(rows);
  let body,
    fallback = false;
  try {
    body = await generate(env, prompt);
    if (!body || body.length > 5000 || /[<>]|!\[|https?:/i.test(body))
      throw Error();
  } catch {
    fallback = true;
    body = rows
      .map(
        (x) =>
          "- " +
          x.date +
          " · " +
          x.kind +
          " · " +
          x.title.replace(/[<>\[\]]/g, ""),
      )
      .join("\n");
  }
  const id = crypto.randomUUID();
  const draft = {
    kind: "weekly",
    id,
    lang: "zh-CN",
    date: end,
    slug: "weekly-" + end,
    tags: "周记",
    title: b.suggestedTitle,
    body,
    autoWeek: end,
    fallback,
  };
  const lock = await env.PRIVATE.put(key, JSON.stringify({ id, fallback }), {
    onlyIf: { etagDoesNotMatch: "*" },
  });
  if (!lock) return (await env.PRIVATE.get(key)).json();
  try {
    await saveDraft(env.PRIVATE, draft);
  } catch (e) {
    await env.PRIVATE.delete(key);
    throw e;
  }
  return { id, fallback };
}
