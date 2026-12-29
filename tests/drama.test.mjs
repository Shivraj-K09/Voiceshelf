import assert from "node:assert/strict";
import test from "node:test";
import { dramaScene, readDrama } from "../lib/play/drama.ts";
import { romanAloud } from "../lib/play/narrator.ts";
import { prepareStep, renderVoice } from "../lib/play/prepare.ts";
import { beat } from "../lib/play/narrator.ts";
import { rhythm } from "../lib/voices/playback.ts";
import { assignVoice, initialCast } from "../lib/voices/casting.ts";
import { languageCodes } from "../lib/languages.ts";
import { POST } from "../app/api/narrate/route.ts";

const text =
  "Omar found the old boat behind the shed. “It is mine,” said Lila, and she would not look at him. The stranger laughed at them both. ".repeat(
    4,
  );
const known = [
  { name: "Omar", aliases: [], voiceHint: "male", age: "adult", nature: "proud" },
  { name: "Lila", aliases: [], voiceHint: "female", age: "adult", nature: "warm" },
];
const good = `OMAR | man | adult | brave
Lila | woman | adult | loving
Stranger | man | old | dangerous

OMAR | Lila, look at me. That boat has been behind the shed for ten years, and you never said one word?
Lila | (softly) It is mine, Omar. I was afraid you would sell it, the way you sold everything else.
**Stranger** | Good evening. What a lovely family. Please, do not stop because of me.`;

test("a script becomes speeches by the people of this book", () => {
  const { people, lines } = readDrama(good, text, known, "en");
  assert.deepEqual(
    lines.map((l) => l.speaker),
    ["Omar", "Lila", "Stranger"],
  );
  assert.ok(lines[1].say.startsWith("It is mine"), "a note for the actor is not spoken");
  assert.deepEqual(
    people.map((p) => [p.name, p.kind, p.voiceHint, p.age]),
    [
      ["Omar", "brave", "male", "adult"],
      ["Lila", "loving", "female", "adult"],
      ["Stranger", "dangerous", "male", "older"],
    ],
  );
  assert.equal(people[0].nature, "proud", "what the whole-book reader knew is kept");
});

test("a bad script is never paid for", () => {
  const read = (answer, language = "en") => readDrama(answer, text, known, language);
  assert.equal(read(""), undefined);
  assert.equal(read("I am sorry, I cannot help with that."), undefined);
  assert.equal(read(good.replaceAll("Stranger", "Batman")), undefined, "nobody new from outside the book");
  assert.equal(read("Omar | Hello.\nLila | Hi."), undefined, "too short to tell the scene");
  assert.equal(read(good, "hi"), undefined, "the wrong language");
  const told = "Narrator | " + "It was a long night by the water and the wind was cold. ".repeat(6);
  assert.equal(
    read(told + "\nOmar | Look at that boat, Lila.\nLila | I see it."),
    undefined,
    "a narrator who tells it all",
  );
  const long = "I waited for you by the water and you never came. ".repeat(24);
  const cut = readDrama(`Omar | ${long}\nLila | I know, Omar.`, text.repeat(3), known, "en").lines;
  assert.ok(cut.length > 2 && cut.every((l) => l.say.length <= 800));
});

test("a scene ends with a paragraph, and titles and bridges stay outside", () => {
  const p = (source, more) => ({ page: 1, source, ...more });
  const passages = [
    p("Two", { heading: true, opens: true }),
    p("Omar sails home.", { bridge: true }),
    ...Array.from({ length: 80 }, (_, i) => p("The river was quiet that night. ".repeat(3), { opens: i % 4 === 0 })),
    p("Three", { heading: true, opens: true }),
  ];
  const first = dramaScene(passages, 0);
  assert.equal(first.body, 2);
  assert.ok(passages[first.end].opens && first.text.length > 3800 && first.text.length < 5000);
  assert.ok(first.text.includes("\n\n"));
  assert.equal(dramaScene(passages, 78).end, 82);
});

for (const language of languageCodes)
  test(language + ": people in a play sound different from each other, at their own speed", () => {
    const cast = initialCast(language);
    const add = (speaker, hint, kind, age) => assignVoice(cast, language, speaker, hint, [], { kind, age });
    const voices = [
      add("Villain", "male", "dangerous", "adult"),
      add("Second villain", "male", "dangerous", "older"),
      add("Mother", "female", "loving", "adult"),
      add("Detective", "male", "clever", "adult"),
      add("Girl", "female", "brave", "child"),
    ];
    assert.equal(new Set(voices).size, 5);
    assert.ok(cast.slice(1).every((a) => a.pitch === 0 && a.tempo === 1));
    // A Hindi voice speaking English sounded very wrong.
    for (const voice of voices)
      if (voice.includes("_")) assert.equal(voice.split("_")[1], language === "od" ? "or" : language);
    if (language === "en")
      assert.deepEqual(
        [voices[0], voices[2], voices[4]],
        ["varun_en_suspense", "ishita_en_stories", "aditi_en_stories"],
      );
  });

test("the app writes a play, keeps the acting alone, and falls back when the writer fails", async () => {
  const passages = [
    { page: 1, source: "The Boat", heading: true, opens: true },
    ...text
      .split(". ")
      .filter(Boolean)
      .map((source) => ({ page: 1, source: source + ".", opens: true })),
  ];
  const make = () => ({
    language: "en",
    stage: true,
    read: true,
    length: "whole",
    passages: passages.map((p, sourceId) => ({ ...p, sourceId })),
    parts: [],
    names: ["Narrator"],
    assignments: initialCast("en"),
    clips: [],
    durations: [],
    index: 0,
    registry: structuredClone(known),
  });
  const old = globalThis.fetch,
    warn = console.warn;
  console.warn = () => {};
  let answer = good,
    asked = [];
  globalThis.fetch = async (url, options) => {
    if (url === "/api/narrate") return POST(new Request("http://localhost/api/narrate", options));
    const body = JSON.parse(options.body);
    asked.push(body);
    if (!String(url).includes("/v2/chat")) return new Response("{}", { status: 500 });
    return Response.json({
      id: "x",
      object: "chat.completion",
      created: 1,
      model: body.model,
      choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: answer } }],
    });
  };
  try {
    const signal = new AbortController().signal;
    const book = make();
    await prepareStep(book, "offline", signal);
    // One request to write the scene. The music planner gets nonsense here, so it asks twice at most, and there is no music.
    assert.ok(asked.length >= 2 && asked.length <= 3);
    assert.ok(book.parts.every((p) => !p.music));
    assert.equal(asked[0].model, "deepseekv4.1-flash-1214");
    assert.deepEqual(book.parts.map((p) => p.say ?? p.text).slice(0, 2), [
      "The Boat",
      readDrama(good, text, known, "en").lines[0].say,
    ]);
    assert.equal(book.parts.length, book.passages.length);
    assert.ok(book.parts.every((p) => p.play));
    assert.equal(book.registry.find((p) => p.name === "Omar").kind, "brave");
    assert.equal(rhythm(book.parts[1]), "hold");
    assert.equal(beat(book.parts, book.passages, 1, 2), 300);
    assert.equal(beat(book.parts, book.passages, 2, 3), 450);
    // Two bad scripts, then the careful way. It is broken here too, so the listener gets an honest error.
    answer = "Sorry.";
    asked = [];
    await assert.rejects(prepareStep(make(), "offline", signal));
    assert.equal(asked.filter((b) => b.model.startsWith("deepseek")).length, 2, "no music for a scene that failed");
    assert.ok(asked.some((b) => b.model === "sarvam-105b"));
  } finally {
    globalThis.fetch = old;
    console.warn = warn;
  }
});

test("an actor in a play speaks freely, and other lines keep the manner they were given", async () => {
  const old = globalThis.fetch;
  const sent = [];
  globalThis.fetch = async (_, options) => {
    sent.push(JSON.parse(options.body));
    return new Response(new Blob(["sound"]));
  };
  try {
    const { signal } = new AbortController();
    await renderVoice("en", "offline", "ishita_en_stories", "It fits, it really fits!", signal);
    await renderVoice("en", "offline", "ratan", "The boat sails home.", signal);
    await renderVoice("en", "offline", "ratan", "Hush.", signal, {
      pace: 0.9,
      loudness: 1,
      temperature: 0.7,
      pitch: 0,
    });
  } finally {
    globalThis.fetch = old;
  }
  assert.deepEqual(
    sent.map((body) => [body.temperature, body.pace]),
    [
      [0.95, 1],
      [undefined, 1],
      [0.7, 0.9],
    ],
  );
});

test("a tiger keeps the deep voice, also when a sly little jackal speaks first", () => {
  const cast = initialCast("en");
  const jackal = assignVoice(cast, "en", "Jackal", "male", [], { kind: "dangerous", depth: "light" });
  const tiger = assignVoice(cast, "en", "Tiger", "male", [], { kind: "dangerous", depth: "deep" });
  assert.equal(tiger, "varun_en_suspense");
  assert.notEqual(jackal, "rustom_en_suspense");
});

test("noises a computer voice cannot say are left out, and real words stay", () => {
  const say = (line) =>
    readDrama(
      `Omar | ${line}\nLila | ${"I am sorry, Omar, but the boat is mine and I will not sell it. ".repeat(2)}`,
      text,
      known,
      "en",
    ).lines[0].say;
  assert.equal(
    say("Augrh! It is time to go to the river again, before the rain."),
    "It is time to go to the river again, before the rain.",
  );
  assert.equal(say("Ah, you hurt me. Oh! that boat was our father's."), "You hurt me. That boat was our father's.");
  assert.equal(say("Ha, ha! You are funny, Lila, very funny indeed."), "You are funny, Lila, very funny indeed.");
  assert.equal(
    say("He had a hammer. Ohio is far from here, and so is home."),
    "He had a hammer. Ohio is far from here, and so is home.",
  );
});

test("two men in one scene never get voices of nearly the same height", () => {
  const cast = initialCast("en");
  const father = assignVoice(cast, "en", "Father", "male", [], { kind: "ordinary", depth: "deep" });
  const jackal = assignVoice(cast, "en", "Jackal", "male", [], { kind: "ordinary", depth: "light" });
  assert.deepEqual([father, jackal], ["shubh_en_audiobook", "rohan_en_recovery"]);
  assert.equal(
    assignVoice(cast, "en", "Mother", "female", [], { kind: "ordinary", depth: "middle" }),
    "ishita_en_stories",
  );
});

test("a cruel tiger stays dangerous, also when the writer uses a word we do not know", () => {
  const tiger = {
    name: "Tiger",
    aliases: [],
    voiceHint: "male",
    tone: "intense",
    depth: "very deep",
    nature: "cruel, arrogant",
  };
  const scene = "The Tiger looked at Omar and Omar looked back at him. ".repeat(6);
  const script = `Tiger | man | adult | furious
Omar | man | adult | brave

Tiger | Give him to me, and I will let you live. I am hungry, and I have waited all night.
Omar | You will not have him. Go back to the hills, because this is my house and not yours.`;
  const { people } = readDrama(script, scene, [...known, tiger], "en");
  assert.equal(people.find((p) => p.name === "Tiger").kind, "dangerous");
});

test("Roman numbers are read as numbers, and the word I stays a word", () => {
  for (const [page, voice] of [
    ["CHAPTER I. Down the Rabbit-Hole", "CHAPTER 1. Down the Rabbit-Hole"],
    ["Chapter XIV", "Chapter 14"],
    ["CHAPTER IX.The Mock Turtle's Story", "CHAPTER 9.The Mock Turtle's Story"],
    ["Act II, Scene V", "Act 2, Scene 5"],
    ["IV. The Rabbit Sends in a Little Bill", "4. The Rabbit Sends in a Little Bill"],
    ["I. A Scandal in Bohemia", "1. A Scandal in Bohemia"],
    ["XII", "12"],
    ["He came home after World War II.", "He came home after World War 2."],
    ["King Henry VIII laughed.", "King Henry the Eighth laughed."],
  ])
    assert.equal(romanAloud(page), voice);
  for (const same of [
    "I am late.",
    "I",
    "So do I.",
    "I. I do not know what to say.",
    "That is the part I like.",
    "In this chapter I will tell you a secret.",
    "The book I'd read was gone.",
    "The letter I wrote was long.",
    "Alice and I ran home.",
    "Chapter One",
    "Part of the MIX",
    "It was a mild and civil war.",
    "Malcolm X spoke.",
  ])
    assert.equal(romanAloud(same), same);
});
