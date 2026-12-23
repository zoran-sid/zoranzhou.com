import { getCollection } from "astro:content";
import type { Locale } from "../i18n/utils";
import {
  hasReadableBody,
  isPublished,
  writingCategory,
} from "./content-policy";
import type { WritingEntry } from "./writing-entry";
export { entryPath, type WritingEntry } from "./writing-entry";
export async function getWriting(locale?: Locale): Promise<WritingEntry[]> {
  const collections = await Promise.all([
    getCollection("blog"),
    getCollection("essays"),
    getCollection("research"),
  ]);
  return collections
    .flat()
    .filter(
      (entry) =>
        isPublished(entry) &&
        hasReadableBody(entry) &&
        (!locale || entry.data.lang === locale),
    )
    .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}
export function categoryLabel(entry: WritingEntry, locale: Locale): string {
  const category = writingCategory(entry);
  return locale === "zh-CN"
    ? { technology: "技术实践", research: "研究分析", life: "生活与阅读" }[
        category
      ]
    : {
        technology: "Engineering",
        research: "Research",
        life: "Life & reading",
      }[category];
}
export function displayDate(date: Date, locale: Locale): string {
  return date.toLocaleDateString(locale === "zh-CN" ? "zh-CN" : "en-GB", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
// Short display copy is confined to the homepage and Life feature.
const highlights: Record<
  Locale,
  Record<string, { title: string; summary?: string }>
> = {
  "zh-CN": {
    "building-blog": {
      title: "用 GitHub 和 Cloudflare 搭建个人博客",
      summary:
        "从挑选 Hugo 主题、发布第一篇文章，到绑定自己的域名，记下我把博客搭起来的过程。",
    },
    "agentshield-deep-analysis": {
      title: "AgentShield 如何识别 AI 助手的异常行为",
    },
    "2025-12-31": { title: "2025 年末回顾" },
    "philippines-record": { title: "在菲律宾学英语的三个月" },
    "the-little-prince": { title: "读《小王子》" },
  },
  en: {
    "building-blog": {
      title: "Building a blog with GitHub and Cloudflare",
      summary:
        "How I picked a Hugo theme, published my first post and connected my own domain.",
    },
    "agentshield-deep-analysis": {
      title: "How AgentShield spots unusual AI behavior",
    },
    "minecraft-local-project": { title: "Hosting a Minecraft server at home" },
    "blog-05eb8c3e7156": {
      title: "Three months studying English in the Philippines",
    },
    "essays-7294059c2788": { title: "Reading The Little Prince" },
    "blog-ce9277ed1cbe": { title: "Looking back on 2025" },
  },
};
export function highlight(entry: WritingEntry) {
  const copy = highlights[entry.data.lang];
  return (
    copy[entry.data.translationKey ?? entry.slug] ??
    copy[entry.slug] ?? {
      title: entry.data.title,
      summary: entry.data.description,
    }
  );
}

export function shortDate(date: Date) {
  return date
    .toLocaleDateString("sv-SE", { timeZone: "Asia/Hong_Kong" })
    .replaceAll("-", ".");
}

const selections = {
  "zh-CN": ["building-blog", "agentshield-deep-analysis", "2025-12-31"],
  en: ["building-blog", "agentshield-deep-analysis", "minecraft-local-project"],
} as const;
export function selectWriting(
  entries: WritingEntry[],
  locale: Locale,
): WritingEntry[] {
  return selections[locale].map((key) => {
    const entry = entries.find(
      (entry) =>
        entry.data.lang === locale &&
        (entry.data.translationKey === key || entry.slug === key),
    );
    if (!entry)
      throw new Error(`Missing published homepage selection: ${locale}/${key}`);
    return entry;
  });
}
