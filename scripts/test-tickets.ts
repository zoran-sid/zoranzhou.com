import assert from "node:assert/strict";
import test from "node:test";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "yaml";
import { privacyCheck } from "./content/privacy.mjs";
import {
  displayTicketDate,
  linkedNote,
  newestTickets,
  ticketDay,
  ticketTypes,
} from "../src/lib/ticket-model";
import type { ContentRecord } from "../src/lib/content-policy";
import { ticketFields, ticketJourney } from "../src/lib/ticket-fields";
import { filmIndex, filmTitles } from "../src/lib/ticket-film";
import { initMovieTicket } from "../src/lib/movie-ticket-client";
import type { MediaListItem } from "../src/lib/media/list";

test("film titles match a unique movie in either language and keep sequels distinct", () => {
  const movie: MediaListItem = {
    name: "泥面人 / Clayface",
    category: "movies",
    status: "watched",
    rating: 4,
  };
  const lookup = filmIndex([
    movie,
    { ...movie, category: "books" },
    { ...movie, name: "泥面人 2" },
  ]);
  for (const input of [
    "Ｃｌａｙｆａｃｅ",
    "《泥面人》",
    "Clayface 泥面人",
    "泥面人 / CLAYFACE",
  ]) {
    assert.equal(lookup(input), movie);
  }
  assert.equal(lookup("泥面"), undefined);
  assert.equal(lookup("泥面人3"), undefined);
  assert.equal(lookup("泥面人2")?.name, "泥面人 2");
  const ambiguous = filmIndex([
    movie,
    { ...movie, name: "泥面人", nameEn: "Another film" },
  ]);
  assert.equal(ambiguous("泥面人"), undefined);
  assert.equal(ambiguous("Clayface"), movie);
  assert.deepEqual(filmTitles(movie).spine, ["泥", "面", "人"]);
  for (const name of [
    "很长很长很长的片名",
    "English film",
    "城市 2",
    "电影：续集",
  ])
    assert.deepEqual(filmTitles({ ...movie, name }).spine, []);
});

test("the wallet stays visible for broken posters and each cinema ticket flips independently", () => {
  function mount(complete: boolean, naturalWidth: number) {
    const image = Object.assign(new EventTarget(), { complete, naturalWidth });
    const pass = { hidden: false },
      cinema = { hidden: true },
      front = { hidden: false },
      back = { hidden: true };
    const text = { textContent: "" };
    const button = Object.assign(new EventTarget(), {
      dataset: { front: "正面", back: "背面" },
      setAttribute() {},
      querySelector: () => text,
    });
    const caption = { hidden: true, querySelector: () => button };
    const elements: Record<string, unknown> = {
      "[data-film-poster]": image,
      ".ticket-pass": pass,
      ".cinema": Object.assign(cinema, {
        querySelector: (key: string) =>
          key === ".cinema__front" ? front : back,
      }),
      ".cinema-caption": caption,
    };
    initMovieTicket({
      querySelector: (key: string) => elements[key],
    } as unknown as HTMLElement);
    return { image, pass, cinema, caption, front, back, button, text };
  }
  const cached = mount(true, 270);
  const failed = mount(true, 0);
  assert.ok(cached.pass.hidden && !cached.cinema.hidden);
  assert.ok(
    !failed.pass.hidden && failed.cinema.hidden && failed.caption.hidden,
  );
  const card = mount(false, 0);
  assert.equal(card.pass.hidden, false);
  card.image.naturalWidth = 320;
  card.image.dispatchEvent(new Event("load"));
  assert.ok(card.pass.hidden && !card.cinema.hidden && !card.caption.hidden);
  card.button.dispatchEvent(new Event("click"));
  assert.ok(card.front.hidden && !card.back.hidden && cached.back.hidden);
  assert.equal(card.text.textContent, "背面");
  card.button.dispatchEvent(new Event("click"));
  assert.ok(!card.front.hidden && card.back.hidden);
  card.image.dispatchEvent(new Event("error"));
  assert.ok(!card.pass.hidden && card.cinema.hidden && card.caption.hidden);
});

test("ticket templates render populated fields only, with safe text and complete detail data", () => {
  const movie = {
    variant: "movie",
    cinema: "香港影院",
    startTime: "20:10",
    auditorium: "3",
    seat: "F8",
    endTime: null,
    collectionCode: "<test-code>",
    unknown: "must not render",
  };
  const full = ticketFields("movie", movie, "zh-CN");
  assert.deepEqual(
    full.map((field) => field.value),
    ["香港影院", "20:10", "3", "F8", "<test-code>"],
  );
  assert.equal(ticketFields("movie", movie, "en", true).length, 4);
  assert.equal(ticketFields("movie", undefined, "zh-CN").length, 0);
  assert.equal(
    ticketFields(
      "dining",
      { guests: 0, items: "茶\n咖啡", total: "HK$ 50" },
      "en",
    )[0].value,
    "0",
  );
  assert.equal(
    ticketFields("other", { venue: { nested: "bad" }, time: "  " }, "en")
      .length,
    0,
  );
  assert.deepEqual(
    ticketJourney("flight", {
      from: "香港",
      fromIata: "HKG",
      to: "东京",
      toIata: "NRT",
    }),
    { from: "香港", fromCode: "HKG", to: "东京", toCode: "NRT" },
  );
  assert.equal(ticketJourney("flight", {}), undefined);
  assert.equal(ticketJourney("movie", { from: "香港" }), undefined);
});

test("ticket dates preserve calendar days and reject impossible or timestamp inputs", () => {
  assert.equal(ticketDay("2024-02-29"), "2024-02-29");
  assert.equal(ticketDay(new Date("2026-10-27T00:00:00Z")), "2026-10-27");
  for (const invalid of [
    "2026-02-29",
    "2026-04-31",
    "2026-00-10",
    "2026-13-01",
    "2026-10-27T20:00:00+08:00",
    "",
    null,
    undefined,
    0,
    new Date("invalid"),
    new Date("2026-10-27T20:00:00Z"),
  ]) {
    assert.equal(ticketDay(invalid), undefined, String(invalid));
  }
  const oldZone = process.env.TZ;
  try {
    for (const zone of ["UTC", "Asia/Hong_Kong", "America/Los_Angeles"]) {
      process.env.TZ = zone;
      assert.equal(
        displayTicketDate(new Date("2026-10-27"), "en"),
        "27 Oct 2026",
      );
    }
  } finally {
    if (oldZone === undefined) delete process.env.TZ;
    else process.env.TZ = oldZone;
  }
});

test("ticket ordering uses event dates with deterministic ties, without mutating sources", () => {
  const entries = [
    { slug: "b", data: { date: new Date("2026-09-01") } },
    { slug: "a", data: { date: new Date("2026-09-01") } },
    { slug: "new", data: { date: new Date("2026-10-27") } },
  ];
  assert.deepEqual(
    newestTickets(entries).map((entry) => entry.slug),
    ["new", "a", "b"],
  );
  assert.equal(entries[0].slug, "b");
});

test("note association requires one exact, public, readable note and tolerates cross-language links", () => {
  const note: ContentRecord = {
    collection: "blog",
    slug: "stable-id",
    body: "回忆。",
    data: { format: "note", publication: "approved", lang: "zh-CN" },
  };
  assert.equal(linkedNote("stable-id", [note]), note);
  assert.equal(linkedNote(undefined, [note]), undefined);
  assert.equal(linkedNote("removed", [note]), undefined);
  assert.equal(linkedNote("stable-id", [note, { ...note }]), undefined);
  for (const invalid of [
    { ...note, data: { ...note.data, draft: true } },
    { ...note, data: { ...note.data, publication: "draft" } },
    { ...note, data: { ...note.data, format: "essay" as const } },
    { ...note, collection: "tickets" },
    { ...note, body: "<!-- no public content -->" },
  ])
    assert.equal(linkedNote("stable-id", [invalid]), undefined);
  assert.equal(
    linkedNote("stable-id", [{ ...note, data: { ...note.data, lang: "en" } }])
      ?.slug,
    "stable-id",
  );
});

test("CMS exposes three required fields, separate uploads and a stable optional note reference", () => {
  const config = parse(readFileSync(".pages.yml", "utf8"));
  const collection = config.content.find(
    (entry: { name: string }) => entry.name === "tickets",
  );
  const fields = Object.fromEntries(
    collection.fields.map((field: { name: string }) => [field.name, field]),
  );
  assert.deepEqual(
    collection.fields
      .filter((f: { required: boolean }) => f.required)
      .map((f: { name: string }) => f.name),
    ["title", "date", "type"],
  );
  assert.equal(collection.path, "src/content/tickets");
  assert.equal(collection.filename.template, "ticket-{fields.slug}.md");
  assert.equal(collection.operations.rename, false);
  assert.equal(fields.slug.type, "uuid");
  assert.equal(fields.date.options.time, false);
  assert.equal(fields.date.options.format, "yyyy-MM-dd");
  assert.deepEqual(
    fields.type.options.values.map((v: { name: string }) => v.name),
    [...ticketTypes],
  );
  assert.equal(fields.note.options.collection, "notes");
  assert.equal(fields.note.options.value, "{fields.slug}");
  assert.equal(fields.note.options.multiple, false);
  assert.equal(fields.publication.default, "approved");
  assert.match(fields.photos.description, /3 MB/);
  assert.equal(fields.details.type, "block");
  assert.equal(fields.details.list, false);
  assert.equal(fields.details.blockKey, "variant");
  assert.deepEqual(
    fields.details.blocks.map((block: { name: string }) => block.name),
    [
      "movie",
      "performance",
      "concert",
      "theatre",
      "comedy",
      "exhibition",
      "sport",
      "train",
      "flight",
      "receipt",
      "dining",
      "invoice",
      "travel",
      "other",
    ],
  );
  const detailFields = Object.fromEntries(
    fields.details.blocks.map(
      (block: { name: string; fields: Array<{ name: string }> }) => [
        block.name,
        block.fields.map((field) => field.name),
      ],
    ),
  );
  assert.deepEqual(detailFields.movie, [
    "cinema",
    "startTime",
    "endTime",
    "auditorium",
    "seat",
    "screeningFormat",
    "language",
    "collectionCode",
  ]);
  assert.deepEqual(detailFields.train, [
    "fromStation",
    "toStation",
    "departure",
    "arrival",
    "carriage",
    "seat",
    "ticketGate",
    "class",
    "receiptNumber",
  ]);
  assert.deepEqual(detailFields.flight, [
    "from",
    "fromIata",
    "to",
    "toIata",
    "departure",
    "arrival",
    "seat",
    "boardingGate",
    "terminal",
    "boardingGroup",
  ]);
  assert.deepEqual(detailFields.invoice, [
    "taxId",
    "invoiceCode",
    "invoiceNumber",
    "buyer",
    "item",
  ]);
  const media = config.media.find(
    (item: { name: string }) => item.name === fields.photos.options.media,
  );
  assert.equal(media.input, `public${media.output}`);
  assert.equal(media.output, "/ticket-images");
  assert.equal(media.rename, "random");
  assert.ok(!media.extensions.includes("svg"));
});

test("unapproved ticket photos cannot silently enter the build", async () => {
  const root = mkdtempSync(join(tmpdir(), "zoran-ticket-privacy-"));
  try {
    mkdirSync(join(root, "tickets"));
    const path = join(root, "tickets", "ticket.md");
    for (const publication of [
      "",
      "publication: draft\n",
      "publication: approved\ndraft: true\n",
    ]) {
      writeFileSync(
        path,
        `---\ntitle: Test\n${publication}photos: [/ticket-images/test.jpg]\n---\n`,
      );
      await assert.rejects(privacyCheck(root), /草稿含可能被编译或复制的资源/);
    }
    writeFileSync(
      path,
      "---\ntitle: Test\npublication: approved\nphotos: [/ticket-images/test.jpg]\n---\n",
    );
    await privacyCheck(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
