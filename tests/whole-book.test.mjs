import test from "node:test";
import assert from "node:assert/strict";
import {
  bookParts,
  choices,
  chooseScenes,
  cutToLength,
  everyone,
  findStory,
  introductions,
  readNotes,
  segments,
  segmentText,
  rupeesLeft,
  trial,
} from "../lib/play/whole-book.ts";
import { splitPage } from "../lib/books/read-book.ts";
import { namedIn } from "../lib/play/people.ts";
import { bookId } from "../lib/books/library.ts";
import { nextStep } from "../lib/play/prepare.ts";
import { initialCast } from "../lib/voices/casting.ts";
import { POST } from "../app/api/narrate/route.ts";

const signal = new AbortController().signal;
const people = ["Asha", "Vikram", "Old Meera", "Rohit"];
/** A made-up novel: each chapter has talk, action and long descriptions. */
function novel(chapters, pages = 10) {
  const text = [];
  for (let c = 1; c <= chapters; c++) {
    text.push(`Chapter ${c}`);
    for (let p = 0; p < pages; p++) {
      const [a, b] = [people[(c + p) % 4], people[(c + p + 1) % 4]];
      text.push(
        `${a} walked to the river with ${b} on day ${c * 100 + p}. ` +
          "The long road was dry and the trees stood still in the heat. ".repeat(24),
      );
      text.push(
        `"Did you hide the letter?" asked ${a}. "I burned it last night," said ${b}. "Then we are both lost," said ${a}.`,
      );
    }
  }
  return splitPage(text.join("\n"), 1);
}
const book = (passages, length) => ({
  language: "en",
  stage: true,
  length,
  passages,
  parts: [],
  names: ["Narrator"],
  assignments: initialCast("en"),
  clips: [],
  durations: [],
  index: 0,
  bookId: bookId({ passages }),
});

test("cutting a book loses nothing, starts at titles and never cuts a conversation", () => {
  const passages = novel(12);
  const list = segments(passages);
  assert.equal(list[0].from, 0);
  assert.equal(list.at(-1).to, passages.length);
  list.slice(1).forEach((s, i) => {
    assert.equal(s.from, list[i].to);
    assert.ok(!(passages[s.from].dialogue && passages[s.from - 1].dialogue));
  });
  const parts = bookParts(list, passages);
  assert.deepEqual(parts.flat(), list);
  assert.ok(parts.every((p) => p.length <= 24 && p.reduce((sum, s) => sum + s.letters, 0) <= 34_000));
});

test("the choices are honest: a short story is never called an hour, and a long book shows what every word costs", () => {
  assert.deepEqual(
    choices(novel(1, 1)).map((c) => c.length),
    ["whole", "exact"],
  );
  const long = choices(novel(100));
  assert.deepEqual(
    long.map((c) => c.length),
    ["half", "hour", "whole", "exact"],
  );
  assert.equal(long[0].minutes, 30);
  assert.ok(long[0].rupees > 52 && long[0].rupees < 70);
  assert.ok(long[3].rupees > long[0].rupees * 16);
});

test("notes the book does not support are dropped", () => {
  const passages = novel(1, 4);
  const part = segments(passages);
  const note = (gist) => ({ gist, weight: 5 });
  const raw = {
    kind: "fiction",
    people: [
      {
        name: "Asha",
        aliases: ["Queen Asha", "Meera"],
        years: 9,
        voiceHint: "female",
        tone: "playful",
        nature: "brave",
        speech: "fast",
      },
      { name: "Napoleon", aliases: [], years: 40, voiceHint: "male", tone: "bold", nature: "", speech: "" },
      { name: "narrator", aliases: [], years: 40, voiceHint: "male", tone: "calm", nature: "", speech: "" },
    ],
    scenes: Object.fromEntries(
      part.map((_, i) => [
        i,
        note(["Then Napoleon arrives at the river.", "They find 900 letters.", "They talk about a letter."][i % 3]),
      ]),
    ),
  };
  const notes = readNotes(raw, part, passages, "en");
  assert.deepEqual(
    notes.people.map((p) => [p.name, p.age, p.years, p.aliases]),
    [["Asha", "child", 9, ["Meera"]]],
  );
  assert.ok(notes.scenes.every((s, i) => (i % 3 === 2 ? s.gist : !s.gist)));
  for (const bad of [null, {}, { scenes: {} }, { scenes: [] }, "text"])
    assert.equal(readNotes(bad, part, passages, "en"), null);
});

test("two readers who met the same person agree on one, at the age the story first meets them", () => {
  const person = (name, aliases, years) => ({
    name,
    aliases,
    years,
    age: "child",
    tone: "neutral",
    voiceHint: "unknown",
  });
  const all = everyone([
    { people: [person("Kabir", ["Kabs"], 8), person("Asha", [], 30)] },
    { people: [{ ...person("Kabir Rao", ["Kabir"], 40), voiceHint: "male", nature: "stubborn" }] },
  ]);
  assert.deepEqual(
    all.map((p) => p.name),
    ["Kabir", "Asha"],
  );
  assert.equal(all[0].years, 8);
  assert.equal(all[0].voiceHint, "male");
  assert.equal(all[0].nature, "stubborn");
});

test("a short play keeps the beginning, the ending and what matters most, from every part of the book", () => {
  const passages = novel(100);
  const scenes = segments(passages).map((s, i) => ({
    ...s,
    weight: i % 9 === 4 ? 5 : 1 + (i % 4),
    gist: "They talk about a letter.",
  }));
  const chosen = chooseScenes(scenes, "hour", [7, 8, 99999, -1]);
  const order = [...chosen].sort((a, b) => a - b);
  assert.equal(order[0], 0);
  assert.equal(order.at(-1), scenes.length - 1);
  const spoken = order.reduce((sum, i) => sum + scenes[i].letters * 0.6, 0);
  assert.ok(spoken > 45_000 && spoken < 54_000, String(spoken));
  const biggestHole = Math.max(...order.slice(1).map((n, i) => n - order[i]));
  assert.ok(biggestHole < scenes.length / 8, "no part of the book disappears");
  const play = cutToLength(passages, scenes, chosen);
  const bridges = play.filter((p) => p.bridge);
  assert.ok(bridges.length > 5);
  // Everything else is the book's own text, in the book's own order.
  const own = play.filter((p) => !p.bridge).map((p) => passages.indexOf(p));
  assert.ok(own.every((at, i) => at >= 0 && (!i || at > own[i - 1])));
  assert.equal(chooseScenes(scenes, "whole").size, scenes.length);
  // One big story inside a collection: the play ends with it, not with the last tale of the book.
  const story = [...chooseScenes(scenes, "half", [5, 30, 60, 90, 120])].sort((a, b) => a - b);
  assert.deepEqual([story[0], story.at(-1)], [5, 120]);
});

/** Runs the real app code and route with a pretend Sarvam. */
async function withSarvam(answer, run) {
  const old = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (url === "/api/narrate") return POST(new Request("http://localhost/api/narrate", options));
    const body = JSON.parse(options.body);
    const result = await answer(body.response_format.json_schema, body.messages[1].content, body);
    if (result instanceof Response) return result;
    return Response.json({
      id: "x",
      object: "chat.completion",
      created: 1,
      model: body.model,
      choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(result) } }],
    });
  };
  try {
    return await run();
  } finally {
    globalThis.fetch = old;
  }
}
const reader = (schema) => ({
  kind: "fiction",
  people: [
    {
      name: "Asha",
      aliases: [],
      years: 9,
      voiceHint: "female",
      tone: "playful",
      nature: "brave and curious",
      speech: "quick questions",
    },
  ],
  scenes: Object.fromEntries(
    Object.keys(schema.schema.properties.scenes.properties).map((i) => [
      i,
      { gist: "They talk about a letter.", weight: 1 + (i % 5) },
    ]),
  ),
});

test("a thousand pages: all parts at the same time, one editor, and a one-hour play", async () => {
  const passages = novel(110);
  const letters = passages.reduce((sum, p) => sum + p.source.length, 0);
  assert.ok(letters > 1_600_000, "about a thousand pages");
  const story = book(passages, "hour");
  let running = 0,
    most = 0,
    reads = 0,
    edits = 0;
  await withSarvam(
    async (schema) => {
      if (schema.name === "story") {
        edits++;
        return { beats: [{ happens: "Asha hides a letter.", scenes: [3, 5, 9] }] };
      }
      reads++;
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 25));
      running--;
      return reader(schema);
    },
    async () => {
      const seen = [];
      while (!story.read) await nextStep(story, "offline", signal, undefined, (now, total) => seen.push([now, total]));
      assert.deepEqual(seen.at(-1), [reads, reads]);
    },
  );
  assert.ok(reads >= 55 && reads <= 85, String(reads));
  assert.equal(most, 8);
  assert.equal(edits, 1);
  const spoken = story.passages.reduce((sum, p) => sum + p.source.length, 0) * 0.75;
  assert.ok(spoken > 40_000 && spoken < 62_000, String(spoken));
  assert.equal(story.reading, undefined);
  assert.equal(story.registry[0].nature, "brave and curious");
  assert.ok(JSON.stringify(story.passages).length < letters / 10, "a saved play is small");
  assert.equal(story.bookId, bookId({ passages }), "still known as the same book");
});

test("a lost part is asked for again, and nothing that was read is paid for twice", async () => {
  const story = book(novel(12), "hour");
  const asked = {};
  let broken = true;
  await withSarvam(
    async (schema, user) => {
      if (schema.name === "story") return new Response("{}", { status: 500 });
      const id = user;
      asked[id] = (asked[id] ?? 0) + 1;
      if (broken && Object.keys(asked).indexOf(id) === 1) return new Response("{}", { status: 500 });
      return reader(schema);
    },
    async () => {
      await nextStep(story, "offline", signal);
      assert.equal(story.reading.parts.filter((p) => !p).length, 1);
      const saved = structuredClone(story);
      await assert.rejects(nextStep(saved, "offline", signal));
      broken = false;
      // Without the story editor the weights decide, and the show goes on.
      while (!saved.read) await nextStep(saved, "offline", signal);
      assert.ok(saved.passages.length > 10);
    },
  );
  assert.deepEqual(Object.values(asked).sort(), [...Array(Object.keys(asked).length - 1).fill(1), 3]);
});

test("a short story is read once, stays whole, and its people are cast from what the reader found", async () => {
  const passages = novel(1, 4);
  const story = book(passages, "whole");
  let calls = 0;
  await withSarvam(
    (schema) => (calls++, reader(schema)),
    () => nextStep(story, "offline", signal),
  );
  assert.equal(calls, 1);
  assert.equal(story.passages, passages);
  assert.equal(story.registry[0].years, 9);
  assert.ok(segmentText(passages, segments(passages)[0]).length > 100);
});

test("a new listener tries a long book for about ten rupees, and a tiny story has nothing to ask", () => {
  const long = novel(110);
  assert.equal(trial(long, "half").needed, true);
  assert.ok(trial(long, "half").rupees <= 16, String(trial(long, "half").rupees));
  assert.ok(trial(novel(20), "half").rupees <= 11);
  assert.equal(trial(novel(1, 1), "whole").needed, false);
  const play = long.slice(0, 200);
  assert.ok(rupeesLeft(play, 100, "half") < rupeesLeft(play, 0, "half"));
});

test("the narrator says who an old person or a child is, once, and only if the scene did not", () => {
  const people = [
    { name: "Dev", aliases: [], age: "older", who: "Tara's grandfather" },
    { name: "Tara", aliases: [], age: "child", who: "an eight-year-old girl" },
    { name: "Leena", aliases: [], age: "adult", who: "Tara's mother" },
    { name: "Omar", aliases: [], age: "older" },
  ];
  const rows = (...list) =>
    list.map(([speaker, text, say], from) => ({
      from,
      passage: { page: 1, source: text },
      part: { speaker, text, say },
    }));
  const lines = rows(
    ["Narrator", "The door opened."],
    ["Dev", "Come in."],
    ["Leena", "Thank you."],
    ["Tara", "Hello!"],
    ["Dev", "Sit."],
    ["Omar", "Yes."],
  );
  assert.deepEqual(introductions(lines, ["Narrator"], people), [
    { before: 1, say: "Dev, Tara's grandfather." },
    { before: 3, say: "Tara, an eight-year-old girl." },
  ]);
  assert.deepEqual(introductions(lines, ["Narrator", "Dev", "Tara"], people), []);
  const told = rows(["Narrator", "Her grandfather opened the door."], ["Dev", "Come in."]);
  assert.deepEqual(introductions(told, [], people), []);
  // A line the narrator does not read out tells the listener nothing.
  const silent = rows(["Narrator", "said her grandfather.", ""], ["Dev", "Come in."]);
  assert.equal(introductions(silent, [], people).length, 1);
});

test("who someone is comes from the book, in the listener's language", () => {
  const passages = novel(1, 4);
  const part = segments(passages);
  const who = (label, language = "en") => {
    const raw = reader({
      schema: { properties: { scenes: { properties: Object.fromEntries(part.map((_, i) => [i, 1])) } } },
    });
    raw.people[0].who = label;
    return readNotes(raw, part, passages, language).people[0].who;
  };
  assert.equal(who("Vikram's little sister."), "Vikram's little sister");
  assert.equal(who("Napoleon's little sister"), undefined);
  assert.equal(who("Asha"), undefined);
  assert.equal(who("a girl who walks to the river every day"), undefined);
  assert.equal(who("a small girl", "hi"), undefined);
  assert.equal(who("छोटी लड़की", "hi"), "छोटी लड़की");
});

test("an old animal is cast by the age it acts, not by its own years", () => {
  const passages = novel(1, 4);
  const part = segments(passages);
  const cast = (age, years) => {
    const scenes = Object.fromEntries(part.map((_, i) => [i, { gist: "They talk.", weight: 3 }]));
    const person = { name: "Vikram", aliases: [], age, years, voiceHint: "male", tone: "calm" };
    const [found] = readNotes({ kind: "fiction", people: [person], scenes }, part, passages, "en").people;
    return [found.age, found.years];
  };
  assert.deepEqual(cast("older", 15), ["older", undefined]);
  assert.deepEqual(cast("older", 65), ["older", 65]);
  assert.deepEqual(cast(undefined, 9), ["child", 9]);
});

test("when the reader only types blank lines, it is stopped and asked again", async () => {
  const story = book(novel(1, 4), "whole");
  const asked = [];
  await withSarvam(
    (schema, _, body) => {
      asked.push(body.temperature);
      assert.ok(body.stop.length <= 4 && body.stop.every((s) => !s.trim()));
      return asked.length < 3 ? "a broken answer" : reader(schema);
    },
    () => nextStep(story, "offline", signal),
  );
  assert.deepEqual(asked, [0.2, 0.5, 0.7]);
  assert.equal(story.read, true);
});

test("a note may name someone from the scene beside it, but never a stranger", () => {
  const texts = ["Asha hid the letter.", "She ran to the Old Mill.", "Ravi opened the gate.", "It rained all night."];
  const passages = texts.map((source) => ({ page: 1, source }));
  const part = texts.map((t, i) => ({ from: i, to: i + 1, letters: t.length }));
  const person = (name) => ({ name, aliases: [], age: "adult", tone: "calm", voiceHint: "unknown" });
  const gists = [
    "Asha hides the letter.",
    "Asha meets Ravi at the Old Mill.",
    "Ravi opens the gate.",
    "Asha sees Kabir.",
  ];
  const scenes = Object.fromEntries(gists.map((gist, i) => [i, { gist, weight: 3 }]));
  const notes = readNotes({ kind: "fiction", people: [person("Asha"), person("Ravi")], scenes }, part, passages, "en");
  assert.deepEqual(
    notes.scenes.map((s) => s.gist),
    [...gists.slice(0, 3), ""],
  );
});

test("a piece starts with a paragraph, and skipped chapters keep their titles in order", () => {
  const talk = (n) => [
    { page: 1, source: "“" + "Look at the river. ".repeat(20) + "”", dialogue: true, opens: true },
    { page: 1, source: "said Asha " + n + "." },
  ];
  const chapter = (name) => [
    { page: 1, source: name, heading: true, opens: true },
    ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap(talk),
  ];
  const passages = [...chapter("One"), ...chapter("Two"), ...chapter("Three")];
  const list = segments(passages);
  assert.ok(list.length > 3 && list.every((s) => passages[s.from].opens));
  const scenes = list.map((s, i) => ({ ...s, weight: 3, gist: "Asha looks at river " + i + "." }));
  const play = cutToLength(passages, scenes, new Set([0, scenes.length - 1]));
  const titles = play.map((p, i) => (p.heading ? i : -1)).filter((i) => i >= 0);
  assert.deepEqual(
    titles.map((i) => play[i].source),
    ["One", "Two", "Three"].slice(0, titles.length),
  );
  assert.ok(play[titles[1] + 1].bridge || !play[titles[1] + 1].heading);
});

test("the editor's scenes stay together: a few whole stretches, not many small bits", () => {
  const scenes = Array.from({ length: 120 }, (_, i) => ({ from: i, to: i + 1, letters: 1600, weight: 4, gist: "" }));
  const keep = [0, 1, 2, 3, 4, 20, 21, 22, 23, 40, 41, 42, 43, 60, 61, 62, 63, 80, 81, 82, 83, 100, 101, 102, 103];
  const chosen = [...chooseScenes(scenes, "half", keep)].sort((a, b) => a - b);
  assert.deepEqual(chosen.slice(0, 5), [0, 1, 2, 3, 4]);
  assert.deepEqual(chosen.slice(-4), [100, 101, 102, 103]);
  const alone = chosen.filter((i) => !chosen.includes(i - 1) && !chosen.includes(i + 1));
  assert.deepEqual(alone, []);
});

test("a stretch that is too long keeps its beginning instead of falling to pieces", () => {
  const scenes = Array.from({ length: 70 }, (_, i) => ({ from: i, to: i + 1, letters: 1600, weight: 4, gist: "" }));
  const keep = [0, ...Array.from({ length: 18 }, (_, i) => i + 3), 40, 41, 42, 60, 61, 62];
  const chosen = chooseScenes(scenes, "half", keep);
  for (const i of [0, 3, 4, 5, 6, 7, 60, 61, 62]) assert.ok(chosen.has(i), "scene " + i);
});

test("the pages around a story are cut, its title stays, and a strange answer cuts nothing", async () => {
  const text = [
    "River Tales",
    "All rights reserved. Printed in Pune.",
    "The river was high.",
    ...Array.from({ length: 20 }, (_, i) => "Asha crossed the river again on day " + i + "."),
    "Then she went home.",
    "Also from this publisher",
    "Hill Tales.",
  ];
  const passages = text.map((source) => ({ page: 1, source }));
  const cut = (start, end, language = "en") =>
    findStory(passages, language, async (edge) => (edge === "start" ? start : end));
  const start = { title: "River Tales", spoken: "River Tales", found: true, extra: 1, line: 2 };
  const end = { found: true, line: 23 };
  const good = await cut(start, end);
  assert.deepEqual(
    good.passages.map((p) => p.source),
    ["River Tales", ...text.slice(2, 24)],
  );
  assert.ok(good.passages[0].heading);
  // One line too far is one lost sentence, so the line beside it is trusted.
  assert.equal((await cut({ ...start, line: 3 }, end)).passages[1].source, "The river was high.");
  assert.equal((await cut(start, { ...end, line: 12 })).passages.at(-1).source, "Then she went home.");
  const list = ["One", "Two", "Three", "Four", "One"].map((source) => ({ page: 1, source }));
  const listed = await findStory([...list, ...passages.slice(2, 24)], "en", async (edge) => ({
    found: true,
    line: edge === "start" ? 0 : 26,
  }));
  assert.deepEqual(
    listed.passages.slice(0, 2).map((p) => p.source),
    ["One", "The river was high."],
  );
  // The title is spoken in the listener's language, and never one that the book does not have.
  assert.equal((await cut({ ...start, spoken: "नदी की कहानियाँ" }, end, "hi")).passages[0].source, "नदी की कहानियाँ");
  assert.equal((await cut({ ...start, title: "Hill Songs" }, end)).title, "");
  for (const bad of [{}, { found: false, line: 5 }, { found: true, line: 99 }, { found: true, line: "2" }])
    assert.equal((await cut(bad, bad)).passages, passages);
  assert.equal((await cut({ ...start, extra: 21, line: 22 }, end)).passages, passages);
});

test("titles that a file marks are titles, but a whole paragraph is not", () => {
  const long = "This paragraph only looks like a title because somebody liked large letters, and it goes on and on. ";
  const passages = splitPage("\u0001The Pool of Tears\n\nAlice cried.\n\n\u0001" + long, 2);
  assert.deepEqual(
    passages.map((p) => [!!p.heading, p.source]),
    [
      [true, "The Pool of Tears"],
      [false, "Alice cried."],
      [false, long.trim()],
    ],
  );
});

test("somebody called the White Rabbit keeps the name in every part", () => {
  const passages = [{ page: 1, source: "The White Rabbit ran past Alice." }];
  const part = segments(passages);
  const found = (name) =>
    readNotes({ people: [{ name, aliases: [] }], scenes: { 0: { gist: "", weight: 3 } } }, part, passages, "en").people;
  assert.deepEqual(
    ["the White Rabbit", "The White Rabbit", "White Rabbit"].map((name) => found(name)[0]?.name),
    ["White Rabbit", "White Rabbit", "White Rabbit"],
  );
});

test("a person is in a scene only when the scene names them", () => {
  assert.ok(namedIn("“Off with her head!” said the King.", "King"));
  assert.ok(namedIn("मीरा ने दीया जलाया।", "मीरा"));
  assert.ok(!namedIn("Alice was looking at her two feet on the path.", "King"));
  assert.ok(!namedIn("Alice was looking at her two feet on the path.", "Two"));
  assert.ok(!namedIn("Alice was looking at her two feet on the path.", "Pat"));
});
