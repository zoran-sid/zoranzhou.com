import assert from "node:assert/strict";
import { parseMediaList } from "../src/lib/media/list";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import activity from "../src/data/github-activity.json";
const root = join(process.cwd(), "dist");
assert.ok(existsSync(root), "Run npm run build first");
const files = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(directory, entry.name))
      : [join(directory, entry.name)],
  );
const allFiles = files(root);
const htmlFiles = allFiles.filter((file) => file.endsWith(".html"));
const commentIndex = JSON.parse(readFileSync(join(root, "comment-pages.json"), "utf8"));
assert.equal(commentIndex.version, 1);
assert.ok(commentIndex.pages.length > 0);
assert.equal(new Set(commentIndex.pages.map((page: {path: string}) => page.path)).size, commentIndex.pages.length);
for (const page of commentIndex.pages) {
  assert.match(page.path, /^\/(zh-CN|en)\/(blog|essays|research|tickets)\//);
  assert.ok(page.title.trim());
  const html = readFileSync(join(root, page.path.slice(1), "index.html"), "utf8");
  assert.ok(html.includes('data-comments'), `${page.path}: only public discussion pages enter the index`);
  assert.ok(html.includes(`path=${encodeURIComponent(page.path)}`), `${page.path}: article-specific comment subscription`);
}
assert.doesNotMatch(JSON.stringify(commentIndex), /netguard/i);
const origin = "https://zoranzhou.com";
const sourceBooks = parseMediaList(
  readFileSync("src/content/media.md", "utf8"),
).filter((item) => item.category === "books");
const htmlAt = (path: string) =>
  readFileSync(join(root, path, "index.html"), "utf8");
const pathExists = (path: string) =>
  (path === "/" && existsSync(join(process.cwd(), "functions/index.ts"))) ||
  (existsSync(join(root, decodeURIComponent(path))) &&
    statSync(join(root, decodeURIComponent(path))).isFile()) ||
  existsSync(join(root, decodeURIComponent(path), "index.html"));
const attrs = (tag: string) =>
  Object.fromEntries(
    [...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((match) => [
      match[1],
      match[2].replaceAll("&amp;", "&"),
    ]),
  );
const legacyArchives = [
  "essays",
  "research",
  "blog/formats/guide",
  "blog/formats/research",
  "blog/formats/essay",
  "blog/topics/technology",
  "blog/topics/research",
  "blog/topics/life",
];
const failures: string[] = [];
for (const file of htmlFiles) {
  const html = readFileSync(file, "utf8");
  const path = "/" + relative(root, file).replace(/index\.html$/, "");
  if (html.includes('<body class="site-body"')) {
    for (const name of ["theme-color", "color-scheme"]) {
      assert.equal(
        [...html.matchAll(new RegExp(`<meta\\s[^>]*name="${name}"[^>]*>`, "g"))]
          .length,
        1,
        `${path}: one ${name} declaration for browser chrome`,
      );
    }
  }
  const [, locale, ...parts] = path.split("/");
  const section = parts.slice(0, -1).join("/");
  if (section === "about" || legacyArchives.includes(section)) {
    const destination = section === "about" ? "now" : section === "essays" ? "library" :
      ["blog/topics/life", "blog/formats/essay"].includes(section) ? "life" : "blog";
    assert.ok(html.includes(`content="0;url=/${locale}/${destination}"`), path);
    assert.ok(html.includes('name="robots" content="noindex"'), path);
  } else {
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1, path + ": one page title");
  }
  assert.ok(
    !/netguard/i.test(html),
    `${path}: excluded project must remain private`,
  );
  const links = [
    ...html
      .replace(/<script\b[\s\S]*?<\/script>/g, "")
      .matchAll(/<(?:a|link)\s[^>]*>/g),
  ]
    .map((match) => attrs(match[0]))
    .filter((tag) => tag.href);
  for (const link of links) {
    const url = new URL(link.href, origin + path);
    if (url.origin !== origin) continue;
    if (!pathExists(url.pathname)) failures.push(`${path} -> ${link.href}`);
  }
  for (const match of html.matchAll(
    /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g,
  ))
    JSON.parse(match[1]);
}
assert.deepEqual(
  [...new Set(failures)],
  [],
  "Every internal link and hreflang must resolve to a built file",
);
for (const locale of ["zh-CN", "en"]) {
  const home = htmlAt(locale);
  assert.equal((home.match(/<h1\b/g) ?? []).length, 1);
  // The Notes entry point stays available before the first published note.
  assert.ok(home.includes("<dialog"));
  assert.ok(!home.includes("hero-radar"));
  const sections = [
    "whoami", "who-title", "who-work", "channels-title", "latest",
    "pattern", "library", "running", "cinema-heading", "contact",
  ];
  let previous = -1;
  for (const id of sections) {
    const position = home.indexOf('id="' + id + '"');
    assert.ok(position > previous, "Home section order: " + id);
    previous = position;
  }
  const profile = home.slice(home.indexOf('id="whoami"'), home.indexOf('id="latest"'));
  assert.ok(profile.includes("data-hk-clock"));
  assert.equal((profile.match(/<img\b/g) ?? []).length, 1);
  assert.ok(profile.includes('alt="Zoran Zhou"'));
  assert.equal((profile.match(/name="profile-role"/g) ?? []).length, 5);
  assert.ok(profile.includes('href="#pattern"'));
  const picks = home.split('id="latest"')[1].split("</section>")[0];
  assert.ok(
    !home.includes('id="notes-heading"') && !home.includes("data-note-entry") &&
      home.includes(`href="/${locale}/blog/formats/note"`),
    "Notes stay in navigation, outside the home layout",
  );
  assert.ok(home.includes(`href="/${locale}/travel"`));
  assert.ok(!home.includes('class="hero-actions"'));
  const guide = htmlAt(`${locale}/travel`);
  assert.ok(guide.includes('href="/zh-CN/blog/taiwan-seven-days-2026"'));
  const notes = htmlAt(`${locale}/blog/formats/note`);
  assert.equal((notes.match(/<h1\b/g) ?? []).length, 1);
  assert.ok(!notes.includes('taiwan-seven-days-2026'));
  const blog = htmlAt(locale + "/blog");
  assert.match(blog, locale === "zh-CN" ? /<h1\b[^>]*>博客<\/h1>/ : /<h1\b[^>]*>Blog<\/h1>/);
  assert.doesNotMatch(blog, /archive-navigation|format-tabs|archive-year/);
  for (const archive of legacyArchives) {
    assert.ok(!blog.includes('href="/' + locale + '/' + archive + '"'));
  }
  function archiveLinks(section: string) {
    const links: string[] = [];
    for (let page = 1; ; page++) {
      const path = locale + "/" + section + (page === 1 ? "" : "/" + page);
      if (!pathExists("/" + path)) break;
      const list = htmlAt(path).match(/<ul class="blog-titles"[^>]*>([\s\S]*?)<\/ul>/)?.[1];
      assert.ok(list, path);
      const rows = [...list.matchAll(/<li\b[^>]*>\s*<a href="([^"]+)"[^>]*>[^<]+<\/a>\s*<\/li>/g)];
      assert.equal(rows.length, (list.match(/<li\b/g) ?? []).length, "Only titles in blog rows");
      links.push(...rows.map((row) => row[1]));
    }
    return links;
  }
  const blogLinks = archiveLinks("blog");
  const lifeLinks = archiveLinks("life");
  const reviewLinks = archiveLinks("library");
  const featured = [...picks.matchAll(/<li\b[^>]*>\s*<a [^>]*href="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(featured).size, featured.length);
  assert.ok(featured.length > 0 && featured.length <= 8);
  assert.ok(home.includes("Pattern of life"));
  assert.ok(home.includes('href="https://github.com/zoran-sid"'));
  assert.equal((home.match(/data-label="[^"]+ · [0-9,]+ (?:次贡献|contributions?)"/g) ?? []).length, Math.ceil((activity.counts.length + new Date(activity.start).getUTCDay()) / 7));
  assert.ok(home.includes('data-weather') && home.includes('https://www.hko.gov.hk/'));
  assert.equal((home.match(/data-level="[0-4]"/g) ?? []).length, activity.counts.length);
  assert.ok(home.includes(locale === "zh-CN" ? "最长连续活跃" : "Longest streak"));
  assert.ok(!home.includes('href="/' + locale + '/about"'));
  for (const path of featured) {
    if (path.includes("/projects/")) continue;
    assert.ok(blogLinks.includes(path), path + " is a public blog post");
    assert.ok(htmlAt(path).includes("article-shell--blog"));
  }
  for (const path of [...blogLinks, ...lifeLinks, ...reviewLinks]) {
    assert.ok(htmlAt(path).includes('data-reading-path="' + path + '"'), path);
  }
  for (const page of [home, blog, notes, guide]) {
    assert.ok(!page.includes("data-reading-path="));
  }
  if (locale === "zh-CN") {
    assert.equal((guide.match(/<details\b[^>]*class="day"/g) ?? []).length, 8);
    assert.ok(guide.includes("沿途住宿") && guide.includes("城际交通"));
    assert.ok(lifeLinks.includes("/zh-CN/blog/2025-06-08"));
    assert.ok(!home.includes("taiwan-seven-days-2026"));
    assert.match(htmlAt("zh-CN/blog/taiwan-seven-days-2026"), /data-reading-format="travel"/);
  }
  assert.ok(!home.includes('href="#"'));
  assert.ok(!home.includes("maplibre-gl.css"));
  assert.ok(home.includes('id="library"') && home.includes('id="running"'));
  assert.ok(
    !home.includes(".gpx") && !home.includes("data-map-item="),
    "Homepage run previews must not load GPX or interactive maps",
  );
  {
    const runs = home.split('id="running"')[1].split("</ol>")[0];
    const paths = [...runs.matchAll(/<path\b[^>]* d="(M[^"]+)"/g)].map((match) => match[1]);
    assert.equal(new Set(paths).size, 3, "Each recent run has its own outline");
    assert.ok(!runs.includes(".gpx"));
  }
  const library = htmlAt(`${locale}/library`);
  assert.equal(
    (library.match(/data-media-item/g) ?? []).length,
    sourceBooks.length,
  );
  assert.ok(library.includes("data-media-cover"));
  assert.ok(library.includes('aria-controls="shelf-books"'));
  const shelf = home.split('id="library"')[1].split("</section>")[0];
  assert.equal((shelf.match(/data-media-item/g) ?? []).length, Math.min(12, sourceBooks.length));
  const tabs = ["life", "travel", "tickets", "photos", "map", "library"];
  for (const tab of tabs) {
    const navigation = htmlAt(locale + "/" + tab).split('class="life-navigation"')[1].split("</nav>")[0];
    const destinations = [...navigation.matchAll(/href="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(destinations, tabs.map(name => "/" + locale + "/" + name));
    assert.equal((navigation.match(/aria-current="page"/g) ?? []).length, 1);
  }
  const media = htmlAt(`${locale}/media`);
  assert.ok(
    media.includes("data-media-browser") && media.includes("data-media-more"),
  );
  assert.match(
    media,
    /data-watched-date="\d{4}-\d{2}-\d{2}"/,
    "Viewing dates remain internal metadata",
  );
  assert.ok(
    media.includes(
      locale === "en"
        ? "https://www.imdb.com/title/"
        : "https://movie.douban.com/subject/",
    ),
  );
  for (const page of [home, library, media]) {
    for (const match of page.matchAll(/src="(\/media\/covers\/[^\"]+)"/g)) {
      assert.ok(pathExists(match[1]), `Local cover exists: ${match[1]}`);
    }
  }
  assert.ok(
    !media.includes('class="media-card__date"'),
    "Viewing dates are not visible",
  );
  assert.ok(home.includes('class="garden-mark"'));
  assert.match(home, /<dialog[^>]*id="mobile-menu"/);
  assert.ok(home.includes('class="subscribe-pill"'));
  assert.ok(home.includes('class="hero-ball"'));
  const about = htmlAt(`${locale}/about`);
  const timeline = htmlAt(locale + "/now");
  assert.ok(about.includes("/" + locale + "/now"));
  assert.ok(timeline.includes("experience-timeline"));
  assert.ok(
    !/Volkswagen|Huawei Global|Sangfor|State Grid|6959 6879|HF1|HF2/.test(
      home + timeline,
    ),
    "Private CV details stay out of the public profile",
  );
  assert.ok(htmlAt(`${locale}/now`).includes('class="moment-list"'));
  assert.ok(htmlAt(`${locale}/map`).includes("maplibre-gl.css"));
  for (const section of [
    "about",
    "now",
    "subscribe",
    "life",
    "projects",
    "blog/formats/note",
    ...legacyArchives,
  ])
    assert.ok(pathExists(`/${locale}/${section}`));
  const subscription = htmlAt(`${locale}/subscribe`);
  assert.ok(subscription.includes(`https://zoranzhou.com/${locale}/rss.xml`));
  assert.ok(subscription.includes('href="https://blogtrottr.com/"'));
  assert.ok(subscription.includes("data-copy-feed"));
  assert.ok(
    (picks.match(/<time\b/g) ?? []).length === featured.length,
    "Latest writing retains publication dates",
  );
  const index = JSON.parse(
    readFileSync(join(root, locale, "search-index.json"), "utf8"),
  ) as { url: string; collection: string; section?: string; date: string }[];
  const archives = [
    ["writing", blogLinks],
    ["life", lifeLinks],
    ["library", reviewLinks],
  ] as const;
  for (const [section, links] of archives) {
    const posts = index.filter(entry => entry.section === section);
    assert.deepEqual([...links].sort(), posts.map(entry => entry.url).sort());
    const dates = new Map(posts.map(entry => [entry.url, entry.date]));
    assert.deepEqual(links.map(url => dates.get(url)), posts.map(entry => entry.date));
    for (const path of links) {
      const crumb = htmlAt(path).split('class="article-breadcrumb"')[1].split("</nav>")[0];
      const target = section === "writing" ? "blog" : section;
      assert.ok(crumb.includes('href="/' + locale + '/' + target + '"'), path);
    }
  }
  if (locale === "zh-CN") {
    assert.ok(lifeLinks.includes("/zh-CN/blog/weekly-2026-12-26"));
  }
  assert.ok(
    index.every(
      (entry) => entry.url.startsWith(`/${locale}/`) && pathExists(entry.url),
    ),
  );
  assert.equal(new Set(index.map((entry) => entry.url)).size, index.length);
  assert.ok(!JSON.stringify(index).toLowerCase().includes("netguard"));
  assert.ok(
    index.some((entry) =>
      entry.url.includes("/lab/learning/typescript-foundations"),
    ),
  );
  if (locale === "zh-CN")
    assert.ok(index.some((entry) => entry.collection === "essays"));
  const feed = readFileSync(join(root, locale, "rss.xml"), "utf8");
  const links = [
    ...feed.matchAll(/<item>[\s\S]*?<link>(.*?)<\/link>[\s\S]*?<\/item>/g),
  ].map((match) => new URL(match[1]));
  assert.ok(links.length > 0);
  for (const [index, item] of [
    ...feed.matchAll(/<item>([\s\S]*?)<\/item>/g),
  ].entries()) {
    const content = item[1].match(
      /<content:encoded>([\s\S]*?)<\/content:encoded>/,
    )?.[1];
    assert.ok(
      content?.trim(),
      `${locale}: RSS item ${index + 1} includes full content`,
    );
    assert.doesNotMatch(
      content,
      /&lt;(?:script|style|iframe)(?:\s|&gt;)/,
      `${locale}: RSS excludes executable page markup`,
    );
  }
  assert.ok(
    feed.includes("href=&quot;https://zoranzhou.com/"),
    `${locale}: RSS internal links use absolute URLs`,
  );
  if (locale === "zh-CN") {
    assert.ok(
      feed.includes("src=&quot;https://zoranzhou.com/"),
      `${locale}: RSS images use absolute URLs`,
    );
  }
  assert.ok(
    links.every(
      (link) =>
        link.pathname.startsWith(`/${locale}/`) &&
        /^\/(zh-CN|en)\/(blog|essays|research)\//.test(link.pathname) &&
        pathExists(link.pathname),
    ),
  );
  const lab = htmlAt(`${locale}/lab`);
  assert.ok(lab.includes("<title>WEB3 LAB</title>"));
  assert.equal((lab.match(/data-state="current"/g) ?? []).length, 1);
  assert.equal((lab.match(/data-state="pending"/g) ?? []).length, 4);
  assert.equal((lab.match(/aria-current="step"/g) ?? []).length, 1);
  assert.ok(lab.indexOf('id="learning"') < lab.indexOf('id="builds"'));
  assert.ok(lab.includes("/lab/learning/typescript-foundations"));
  const learning = htmlAt(
    `${locale}/lab/learning/typescript-foundations${locale === "en" ? "-en" : ""}`,
  );
  assert.ok(learning.includes("| WEB3 LAB</title>"));
  assert.ok(learning.includes(locale === "en" ? "Learning now" : "学习中"));
  assert.ok(
    learning.indexOf('class="lab-entry__content"') <
      learning.indexOf('class="lab-entry__rail"'),
  );
  assert.ok(learning.includes('class="lab-mobile-toc"'));
  assert.ok(lab.includes("web3-lab-favicon"));
  assert.ok(!lab.includes('class="site-header"'));
}
const source = htmlAt("zh-CN/blog/agentshield-deep-analysis");
assert.ok(
  /hreflang="en"[^>]+href="https:\/\/zoranzhou\.com\/en\/blog\/agentshield-deep-analysis-en"/.test(
    source,
  ),
  "Known article translation must point to the translated slug",
);
assert.ok(
  !htmlAt("zh-CN/blog/2025-12-31").includes('hreflang="en"'),
  "Do not invent translations for unpaired writing",
);
assert.ok(
  !allFiles.some((file) =>
    /content-editor|\.env$|settings\.json$|backups\//.test(file),
  ),
  "Local maintenance files must never be published",
);
const phoneImport = htmlAt("zh-CN/map/import");
assert.match(phoneImport, /name="robots" content="noindex"/);
assert.match(phoneImport, /type="file" id="file"/);
assert.match(phoneImport, /type="password"/);
assert.match(phoneImport, /id="confirm" required/);
for (const locale of ["zh-CN", "en"]) {
  const track = htmlAt(locale + "/map/track");
  assert.match(track, /data-mobile="yes"/);
  assert.match(track, /name="robots" content="noindex"/);
}
const routing = JSON.parse(readFileSync(join(root, "_routes.json"), "utf8"));
assert.deepEqual(routing.include, ["/", "/api/photography", "/api/journeys", "/api/weather"]);
console.log(
  `PASS: ${htmlFiles.length} built pages, internal links, metadata, bilingual search/RSS, Lab isolation and production boundaries`,
);
