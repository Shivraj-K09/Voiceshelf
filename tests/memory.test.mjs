import test from "node:test";
import assert from "node:assert/strict";
import { leaks, quoted, recall, remember, unread } from "../lib/play/memory.ts";
import { sceneRequest } from "../lib/play/speakers.ts";
import { extractStory } from "../lib/books/read-book.ts";
import { prepareStep } from "../lib/play/prepare.ts";
import {
  completed,
  listenerHistory,
  performanceFrame,
  recordScene,
  sceneHistory,
  sharedStory,
} from "../lib/play/story-record.ts";
import { POST } from "../app/api/narrate/route.ts";

const signal = new AbortController().signal;
const person = (name, ...aliases) => ({ name, aliases });
const group = (notes, resolved = []) => ({
  ...Object.groupBy(
    notes.filter((n) => n),
    (n) => n.kind ?? "bond",
  ),
  secret: notes.filter((n) => !n?.kind || n.kind === "secret"),
  resolved,
});
const note = (id, kind, about, knows, text, evidence) => ({ id, kind, about, knows, text, evidence });
function learn(sources, people, notes, { memory, resolved = [], start = 0, earlier = 0, speakers = [] } = {}) {
  const passages = sources.map((source, i) => ({ source, dialogue: !!speakers[i] }));
  const parts = passages.map((_, i) => ({ speaker: speakers[i] ?? "Narrator" }));
  return remember(memory, group(notes, resolved), { passages, parts, people, start, end: sources.length, earlier });
}

test("the book decides: only quoted, supported notes are kept", () => {
  const sources = ["Tara hid 2 letters under the floor.", "Dev came home late."];
  const people = [person("Tara"), person("Dev")];
  const good = note(0, "secret", ["Tara"], ["Tara"], "Tara hid 2 letters.", "hid 2 letters");
  const memory = learn(sources, people, [
    good,
    { ...good, evidence: "burned the 2 letters" },
    { ...good, evidence: "the floor. Dev came" },
    { ...good, evidence: 4 },
    { ...good, text: "Tara hid the" },
    { ...good, text: "Tara hid 5 letters." },
    { ...good, kind: "rumour" },
    { ...good, about: ["Zoya"] },
    { ...good, kind: "bond" },
    { ...good, evidence: "2 letters" },
    null,
    "text",
    { ...good, knows: ["Zoya", "Tara"] },
  ]);
  assert.equal(memory.notes.length, 1);
  assert.deepEqual(memory.notes[0].knows, ["Tara"]);
  assert.equal(memory.read, 2);
});

test("a bad or missing answer changes nothing, and its passages are searched next time", () => {
  const old = { notes: [], read: 1 };
  for (const proposal of [undefined, {}, { secret: "none" }])
    assert.equal(remember(old, proposal, { passages: [], parts: [], people: [], start: 1, end: 3, earlier: 0 }), old);
  const passages = ["One.", "Two.", "Three."].map((source) => ({ source }));
  assert.equal(unread(passages, old, 3), 2);
  assert.equal(unread(passages, undefined, 2), 2);
  assert.ok(unread(Array(200).fill({ source: "x".repeat(480) }), undefined, 200) <= 12);
});

test("a name the reader has not met yet delays the note", () => {
  const sources = ["A stranger watched the house.", "Rain fell.", "“I am Omar,” said the stranger."];
  const memory = learn(
    sources,
    [person("Omar")],
    [note(0, "goal", ["Omar"], [], "Someone watches the house.", "watched the house")],
  );
  assert.equal(memory.notes[0].at, 2);
  assert.deepEqual(recall(memory, [person("Omar")], "Omar", 2), []);
});

test("secrets spread, threads close, and rewinding undoes both", () => {
  const people = [person("Mira"), person("Hale")];
  const first = ["Mira had broken the clock.", "Hale searched the hall."];
  const secret = note(0, "secret", ["Mira"], ["Mira"], "Mira broke the clock.", "had broken the clock");
  let memory = learn(first, people, [secret]);
  const all = [...first, "“I broke the clock,” she told Hale.", "“I forgive you,” he said."];
  memory = learn(all, people, [note(0, "secret", ["Mira"], ["Hale"], "Mira broke the clock.", "I broke the clock")], {
    memory,
    start: 2,
    speakers: [, , "Mira", "Hale"],
    resolved: [{ note: 1, id: 1, evidence: "I forgive you" }],
  });
  const known = (before) => recall(memory, people, "Mira Hale", before).map((n) => n.knows);
  assert.deepEqual(known(1), [["Mira"]]);
  assert.deepEqual(known(3), [["Mira", "Hale"]]);
  memory = learn([...all, "The matter of the clock was settled."], people, [], {
    memory,
    start: 4,
    resolved: [{ note: 2, id: 0, evidence: "the clock was settled" }],
  });
  assert.deepEqual(known(5), []);
  assert.deepEqual(known(3), [["Mira", "Hale"]]);
});

test("notes work in Hindi, Telugu and Tamil scripts", () => {
  for (const [name, source, evidence] of [
    ["मीरा", "मीरा ने चाबी नदी में फेंक दी थी।", "चाबी नदी में फेंक दी"],
    ["రవి", "రవి ఆ ఉత్తరాన్ని దాచాడు.", "ఉత్తరాన్ని దాచాడు"],
    ["கவின்", "கவின் அந்தக் கடிதத்தை மறைத்தான்.", "கடிதத்தை மறைத்தான்"],
  ]) {
    const memory = learn(
      [source],
      [person(name)],
      [
        note(0, "secret", [name], [name], "Something was hidden.", evidence),
        note(0, "secret", [name], [name], "Invented.", evidence.split("").reverse().join("")),
      ],
    );
    assert.equal(memory.notes.length, 1, name);
    assert.equal(recall(memory, [person(name)], source, 1).length, 1);
  }
});

test("a written line cannot use a discovery early or a secret its speaker does not know", () => {
  const passages = ["Hello.", "What is that?", "It is a silver compass.", "Fine."].map((source) => ({ source }));
  const slots = passages.map((p, at) => ({ speaker: at % 2 ? "B" : "A", text: p.source, at }));
  const fresh = [{ ...note(2, "secret", ["A"], ["A"], "", "a silver compass"), at: 2 }];
  const draft = [
    { speaker: "A", text: "Hello, friend." },
    { speaker: "B", text: "Is that a compass?" },
    { speaker: "A", text: "A silver compass." },
    { speaker: "B", text: "Your compass is fine." },
  ];
  assert.deepEqual(leaks(slots, draft, passages, [], fresh), { 1: "early_disclosure" });
  const past = [{ ...note(0, "secret", ["A"], ["A"], "", "buried the golden crown"), at: 0 }];
  const guess = (text) => leaks(slots, [null, { speaker: "B", text }, null, null], passages, past, []);
  assert.deepEqual(guess("You buried a crown!"), { 1: "unknown_to_speaker" });
  assert.deepEqual(guess("Is it golden?"), {});
  past[0].knows.push("B");
  assert.deepEqual(guess("You buried a crown!"), {});
});

test("a huge cast keeps an early character this scene names again", () => {
  const names = Array.from(
    { length: 150 },
    (_, i) => "Person" + String.fromCharCode(65 + (i % 26), 97 + Math.floor(i / 26)),
  );
  const passages = [...names.map(() => ({ source: "“Hi.”", dialogue: true })), { source: names[0] + " came back." }];
  const request = sceneRequest(
    passages,
    names.map((speaker) => ({ speaker, text: "“Hi.”" })),
    names.map((n) => person(n)),
  );
  assert.equal(request.known.length, 100);
  assert.ok(request.known.some((p) => p.name === names[0]) && request.known.some((p) => p.name === names[149]));
});

test("a long book stays within its limits", () => {
  let memory,
    passages = [];
  for (let s = 0; s < 80; s++) {
    const start = passages.length;
    for (let i = 0; i < 8; i++)
      passages.push(
        `Asha noticed clue number${String.fromCharCode(97 + (s % 26), 97 + ((s / 26) | 0), 97 + i)} there.`,
      );
    memory = learn(
      passages,
      [person("Asha")],
      passages.slice(start).map((source, id) => note(id, "goal", ["Asha"], [], source, source.slice(5, -7))),
      { memory, start },
    );
  }
  assert.equal(memory.notes.length, 300);
  assert.equal(new Set(memory.notes.map((n) => n.id)).size, 300);
  const found = recall(memory, [person("Asha")], "Asha", passages.length);
  assert.equal(found.length, 12);
});

/** Runs the real app code and route with a pretend Sarvam. */
async function play(text, cast, memoryFor) {
  const old = globalThis.fetch,
    warn = console.warn;
  const seen = { casting: [], memory: [], writer: [], sarvam: 0 };
  console.warn = () => {};
  globalThis.fetch = async (url, options) => {
    if (url === "/api/narrate") return POST(new Request("http://localhost/api/narrate", options));
    const body = JSON.parse(options.body);
    seen.sarvam++;
    const schema = body.response_format.json_schema,
      user = body.messages[1].content;
    let content;
    if (schema.name === "play") {
      const prompt = JSON.parse(user);
      seen.writer.push(prompt);
      content = JSON.stringify({
        turns: prompt.turns.map(({ id, place, source: text, speaker = place.slice(place.indexOf(" ") + 1) }) => ({
          id,
          speaker,
          text: text.replace(/["“”]/g, "").replace(/,$/, "."),
        })),
      });
    } else if (schema.name === "memory") {
      const prompt = JSON.parse(user);
      seen.memory.push(prompt);
      const notes = memoryFor(prompt.scene, seen.memory.length);
      if (!notes) return new Response("{}", { status: 500 });
      content = JSON.stringify(group(notes));
    } else {
      const shared = user.startsWith("Story: ")
        ? JSON.parse(user.split("\n")[0].slice(7))
        : JSON.parse(user.slice(user.lastIndexOf("\n") + 1)).story;
      seen.casting.push(shared);
      const ids = Object.keys(schema.schema.properties.speakers.properties);
      content = JSON.stringify({
        genre: "fiction",
        speakers: Object.fromEntries(ids.map((id, i) => [id, cast[i % cast.length]])),
        cast: cast.map((name) => ({ name, aliases: [], age: "adult", tone: "neutral", voiceHint: "unknown" })),
      });
    }
    return Response.json({
      id: "x",
      object: "chat.completion",
      created: 1,
      model: body.model,
      choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }],
    });
  };
  try {
    let book = await extractStory(new File([text], "book.txt"), "en", signal);
    book.stage = true;
    while (book.parts.length < book.passages.length) {
      // Preparation stops at each scene and moves on once its lines have audio.
      book.clips = Array(book.parts.length).fill(new Blob());
      do {
        await prepareStep(book, "offline", signal);
        book = structuredClone(book);
      } while (book.preparation);
    }
    return { book, seen };
  } finally {
    globalThis.fetch = old;
    console.warn = warn;
  }
}

const story = `Chapter One

Anya was Omar's sister, and she had sold his boat without telling him.

"Where is my boat?" asked Omar. "It drifted away," said Anya.

Chapter Two

The harbour was empty for many years. Omar still wanted his boat back. ${"The gulls came and went, and the old boards of the pier turned grey in the salt wind. ".repeat(12)}

Chapter Three

"I will find it," said Omar. "I know you will," said Anya.`;
const find = (scene) =>
  scene.flatMap(({ text }, id) =>
    text.includes("sold his boat")
      ? [
          note(id, "bond", ["Anya", "Omar"], [], "Anya is Omar's sister.", "Anya was Omar's sister"),
          note(id, "secret", ["Anya", "Omar"], ["Anya"], "Anya sold Omar's boat.", "had sold his boat"),
        ]
      : text.includes("wanted his boat")
        ? [note(id, "goal", ["Omar"], ["Omar"], "Omar wants his boat back.", "still wanted his boat back")]
        : [],
  );

test("later scenes remember earlier ones, including a chapter with no dialogue", async () => {
  const { book, seen } = await play(story, ["Omar", "Anya"], find);
  // Three casting votes, one Prism check, one memory and one script per talking scene. A chapter with no dialogue stays free.
  // This pretend writer only copies the book, so one scene is asked for once more.
  assert.equal(seen.sarvam, 13);
  assert.ok(seen.memory[1].scene.some((p) => p.text.includes("harbour was empty")));
  assert.deepEqual(
    book.memory.notes.map((n) => n.kind),
    ["bond", "secret", "goal"],
  );
  assert.equal(book.memory.read, book.passages.length);
  const prior = seen.memory[1].story;
  assert.equal(seen.casting.length, 6);
  for (const cast of seen.casting.slice(3)) {
    assert.deepEqual(cast.facts, prior.facts);
    assert.equal(cast.scene, prior.scene);
    assert.deepEqual(cast.previous, prior.previous);
  }
  assert.deepEqual(
    prior.facts.map((n) => [n.kind, n.knows, n.line]),
    [
      ["bond", [], "Narrator: Anya was Omar's sister"],
      ["secret", ["Anya"], "Narrator: had sold his boat"],
    ],
  );
  const written = seen.writer.at(-1).story;
  assert.deepEqual(written.cast, prior.cast);
  assert.deepEqual(written.facts.slice(0, 2), prior.facts);
  assert.equal(written.facts[2].kind, "goal", "catch-up reaches the writer immediately");
  assert.equal(written.scene, book.parts[written.scene].scene.first);
  assert.equal(written.version, 1);
  const originalIds = new Map(seen.memory[0].story.cast.map((p) => [p.name, p.id]));
  for (const p of written.cast) assert.equal(p.id, originalIds.get(p.name));
  // The model's own explanation never reaches a prompt.
  assert.ok(!JSON.stringify(seen).includes("Anya sold Omar's boat."));
});

test("the show goes on when memory fails, and the next scene catches up", async () => {
  const { book, seen } = await play(story, ["Omar", "Anya"], (scene, n) => n > 1 && find(scene));
  assert.equal(seen.writer.length, 3);
  assert.equal(seen.writer[0].memory, undefined);
  assert.equal(book.memory.notes.length, 3);
});

test("words said aloud are known to the conversation, but whispers and other chapters are not", () => {
  const passages = [
    { source: "“Old news,”", dialogue: true },
    { source: "Chapter Two", heading: true },
    { source: "“Where were you?”", dialogue: true },
    { source: "“My brother lost his sight.”", dialogue: true },
    { source: "Rain fell." },
  ];
  const people = ["Zoya", "Ira", "Dev"].map((n) => person(n));
  const parts = ["Zoya", "Narrator", "Ira", "Dev", "Narrator"].map((speaker) => ({ speaker }));
  const run = (kind) =>
    remember(undefined, group([note(0, kind, ["Dev"], [], "Dev's brother is blind.", "My brother lost his sight")]), {
      passages,
      parts,
      people,
      start: 0,
      end: 5,
      earlier: 0,
    }).notes;
  assert.deepEqual(run("conflict")[0].knows, ["Dev", "Ira"]);
  assert.deepEqual(run("secret"), []);
  parts[3].reading = "hushed";
  assert.deepEqual(run("conflict")[0].knows, ["Dev"]);
});

test("prompts get the book's lines with the question they answer, never the explanation", () => {
  const passages = [
    { source: "Rain fell." },
    { source: "“Why do you need it?”", dialogue: true },
    { source: "asked Ira." },
    { source: "“My brother lost his sight.”", dialogue: true },
    { source: "Part Two", heading: true },
    { source: "“He was at the tower.”", dialogue: true },
  ];
  const parts = ["Narrator", "Ira", "Narrator", "Dev", "Narrator", "Ira"].map((speaker) => ({ speaker }));
  const base = { about: ["Dev"], text: "Dev is trapped in a cupboard.", evidence: "", at: 3, source: 3 };
  const [one, two] = quoted(
    [
      { ...base, kind: "goal", knows: ["Dev", "Ira"] },
      { ...base, kind: "conflict", knows: ["Dev"] },
      { ...base, kind: "bond", knows: [], source: 5, at: 5 },
    ],
    passages,
    parts,
  );
  assert.deepEqual(one, {
    kinds: ["goal", "conflict"],
    about: ["Dev"],
    knows: ["Dev"],
    at: 3,
    lines: ["Ira: “Why do you need it?”", "Narrator: asked Ira.", "Dev: “My brother lost his sight.”"],
  });
  assert.deepEqual(two.lines, ["Ira: “He was at the tower.”"]);
});

test("listener history excludes skips, background work, unspoken source and later turns on rewind", () => {
  const book = {
    parts: [
      { speaker: "N", text: "Original with a secret", say: "Here we are." },
      { speaker: "N", text: "Hidden attribution", say: "" },
      { speaker: "A", text: "Skipped reply." },
      { speaker: "B", partner: "C", text: "Together." },
      { speaker: "N", text: "Prepared in advance." },
    ],
    clips: Array(5).fill(new Blob()),
    index: 4,
  };
  assert.deepEqual(listenerHistory(book, [], 4), []);
  const heard = [3, 0, 3, 1].reduce(completed, []);
  assert.deepEqual(heard, [
    [0, 2],
    [3, 4],
  ]);
  assert.deepEqual(
    listenerHistory(book, heard, 5).map((t) => t.text),
    ["Here we are.", "Together."],
  );
  assert.equal(listenerHistory(book, heard, 5)[1].partner, "C");
  assert.deepEqual(
    listenerHistory(book, heard, 1).map((t) => t.text),
    ["Here we are."],
  );
  assert.deepEqual(completed(heard, 2), [[0, 4]]);
});

test("source and scene links survive splits, interruptions and structured cloning", () => {
  const passages = [
    { sourceId: 43, source: "Wind. Rain." },
    { sourceId: 44, source: "Enough." },
  ];
  const rows = [
    { from: 0, passage: { source: "Wind." } },
    { from: 0, passage: { source: "" } },
    { from: 0, passage: { source: "Rain." } },
    { from: 1, passage: passages[1] },
  ];
  const entry = structuredClone(recordScene(0, passages, [{ from: 0, turn: 1, pace: "quick", play: [] }], rows));
  assert.deepEqual(entry.originals, { 43: "Wind. Rain." });
  assert.equal(entry.plan[0].turn, 3);
  assert.equal(entry.end, 4);
});

test("a legacy checkpoint resumes without casting again, without changing older passages or voices", async () => {
  const old = globalThis.fetch;
  const book = await extractStory(new File(['"Come in!" said Kavi. "Thanks!" said Lou.'], "old.txt"), "en", signal);
  book.stage = true;
  for (const p of book.passages) delete p.sourceId;
  const calls = [];
  try {
    globalThis.fetch = async (_, opts) => {
      const d = JSON.parse(opts.body);
      if (d.lines) {
        calls.push("cast");
        return Response.json({
          genres: ["fiction", "fiction"],
          cast: [person("Kavi"), person("Lou")],
          lines: d.lines.map((text, i) => ({
            text,
            speaker: d.dialogue.includes(i) ? (i ? "Lou" : "Kavi") : "Narrator",
          })),
        });
      }
      if (d.remember) {
        calls.push("plan");
        return Response.json({ bond: [], plan: [] });
      }
      calls.push("writer");
      assert.ok(d.story);
      return Response.json({ script: d.turns });
    };
    await prepareStep(book, "offline", signal);
    delete book.preparation.historyIds;
    const resumed = structuredClone(book);
    await prepareStep(resumed, "offline", signal);
    await prepareStep(resumed, "offline", signal);
    assert.deepEqual(resumed.assignments, book.assignments);
    assert.deepEqual(calls, ["cast", "plan", "writer"]);
    assert.equal(resumed.parts[0].scene.version, 1);
    assert.ok(book.passages.every((p) => p.sourceId === undefined));
    assert.deepEqual(
      resumed.passages.map((p) => p.sourceId),
      book.passages.map((_, i) => i),
    );
  } finally {
    globalThis.fetch = old;
  }
});

test("only the actor who knows a new secret can use it, until the disclosure", () => {
  const passages = ["The ruby pendant was missing.", "What happened?", "I told you already.", "I know."].map(
    (source) => ({ source }),
  );
  const fresh = [{ ...note(1, "secret", ["A"], ["A"], "", "ruby pendant"), at: 0, until: 2 }];
  const slots = passages.map((p, at) => ({ ...p, at, speaker: "B" }));
  const draft = slots.map(() => ({ speaker: "B", text: "The ruby pendant!" }));
  assert.deepEqual(leaks(slots, draft, passages, [], fresh), { 1: "unknown_to_speaker" });
  draft[1].speaker = "A";
  assert.deepEqual(leaks(slots, draft, passages, [], fresh), {});
});

test("story snapshots are book-local, bounded by scene time and independent of playback position", () => {
  const people = [person("Ren", "R")];
  const source = "Ren buried the amber ring.";
  const book = {
    parts: [
      { speaker: "Ren", text: source },
      { speaker: "Ren", text: "Tomorrow." },
    ],
    passages: [
      { source, sourceId: 0 },
      { source: "Tomorrow.", sourceId: 1 },
    ],
    index: 999,
  };
  book.memory = learn([source], people, [
    note(0, "goal", ["Ren"], ["Ren"], "Ren hid the ring.", "buried the amber ring"),
  ]);
  const past = sceneHistory(book, people, "Ren", 1);
  const packet = sharedStory(book, 1, people, past);
  assert.equal(packet.previous.text, source);
  assert.deepEqual(packet.cast[0].aliases, ["R"]);
  assert.equal(packet.facts[0].source, 0);
  assert.deepEqual(sceneHistory(book, people, "Ren", 0, [1]), []);
  assert.deepEqual(sceneHistory({ ...book, memory: undefined }, people, "Ren", 1, [1]), []);
  const frame = performanceFrame(book, 1, people, [], past, { plan: [], memory: book.memory });
  assert.deepEqual(frame.story, packet);
});
