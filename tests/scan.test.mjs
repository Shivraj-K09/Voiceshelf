import { expect, test } from "bun:test";
import { inOrder, joinPages, pageText, unread } from "../lib/books/scan";
import { buildStory } from "../lib/books/read-book";

const block = (layout_tag, text, reading_order) => ({ layout_tag, text, reading_order });

test("a page keeps the story and drops page numbers, running titles and pictures", () => {
  const text = pageText([
    block("paragraph", "“Good hunting,” said\nMother Wolf.", 3),
    block("header", "THE JUNGLE BOOK", 1),
    block("chapter-title", "## Mowgli’s Brothers", 2),
    block("Page Number", "12", 5),
    block("image", "A drawing of a wolf.", 4),
    block("paragraph", "— 12 —", 6),
  ]);
  expect(text).toBe("Mowgli’s Brothers\n\n“Good hunting,” said Mother Wolf.");
});

test("a headline is a title, not a running header", () => {
  expect(pageText([block("headline", "The Red Lamp", 1)])).toBe("The Red Lamp");
});

test("a title that shares a block with the running header is kept", () => {
  const header = (text, height) =>
    pageText([{ layout_tag: "header", text, bbox_norm: [0.3, 0.03, 0.7, 0.03 + height] }]);
  expect(header("AESOP FOR CHILDREN\n\nThe Wolf and the Dog", 0.12)).toBe("The Wolf and the Dog");
  expect(header("Chapter 1\n\nThe Wolf", 0.12)).toBe("Chapter 1\n\nThe Wolf");
  expect(header("41\n\nAESOP FOR CHILDREN", 0.03)).toBe("");
});

test("words cut at the end of a line come back together", () => {
  expect(pageText([block("paragraph", "He walked to the moun-\ntain.", 1)])).toBe("He walked to the mountain.");
  expect(pageText([block("paragraph", "a well-known man", 1)])).toBe("a well-known man");
});

test("a sentence that runs on to the next page is joined", () => {
  const long = "Father Wolf woke up from his long rest, scratched himself, and looked out over the hills to";
  expect(joinPages([long, "see the moon.\n\nThen he slept."])).toEqual([long + " see the moon.", "Then he slept."]);
  expect(joinPages([long, "", "see the moon."])).toEqual([long + " see the moon.", "", ""]);
  expect(joinPages([long.slice(0, -2) + "moun-", "tain."])[0]).toEndWith("mountain.");
});

test("finished paragraphs, titles and new chapters stay apart", () => {
  const done = "Father Wolf woke up from his long rest, scratched himself, and looked out over the hills.";
  for (const pages of [
    [done, "Then he slept."],
    ["The Jungle Book", "It was seven o’clock."],
    [done.slice(0, -1), "Chapter 2"],
    [done.slice(0, -1) + "।", "फिर वह सो गया।"],
  ])
    expect(joinPages(pages)).toEqual(pages);
});

test("photos are read in page order", () => {
  const names = inOrder(["page 10.jpg", "page 2.jpg", "page 1.jpg"].map((name) => new File(["x"], name)));
  expect(names.map(({ name }) => name)).toEqual(["page 1.jpg", "page 2.jpg", "page 10.jpg"]);
});

test("only pages without words are paid for, and an empty page counts as read", () => {
  expect(unread({ known: { 0: "Title", 2: "" } }, 4)).toEqual([1, 3]);
});

test("scanned pages become a story with speech and a title", () => {
  const { passages } = buildStory(["Chapter 1\n\n“Who is there?” asked Nora. Nobody answered.", ""], "en");
  expect(passages[0].heading).toBe(true);
  expect(passages.some(({ dialogue, source }) => dialogue && source.includes("Who is there?"))).toBe(true);
});
