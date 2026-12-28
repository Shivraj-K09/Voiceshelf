import test from "node:test";
import assert from "node:assert/strict";
import { arrange, goodEchoes, moveNotes, pieces, planScene, stageRows } from "../lib/play/plan-and-turns.ts";
import { parsePlay } from "../lib/play/script-reply.ts";
import { checkScript } from "../lib/play/script-checks.ts";
import { beat } from "../lib/play/narrator.ts";
import { extractStory } from "../lib/books/read-book.ts";
import { prepareScene } from "../lib/play/prepare.ts";
import { POST } from "../app/api/narrate/route.ts";

const signal = new AbortController().signal;
const speech = "“The bridge is closed tonight. Nobody has crossed it since the storm. Take the lower road instead.”";

test("long lines are cut after sentences in any script, and always join back to the book", () => {
  assert.equal(pieces(speech).length, 3);
  for (const text of [
    speech,
    "Short. Lines. Stay.",
    "Mr. Rao met Dr. Sen at the old harbour gate. They argued about the missing boat for an hour.",
    "मीरा ने दरवाज़ा खोला और बाहर देखा। वहाँ कोई नहीं था, सिर्फ़ बारिश हो रही थी। वह डर गई।",
    "No end mark here but it goes on and on for quite a long while without stopping",
  ])
    assert.equal(pieces(text).join(" "), text);
  assert.equal(pieces("मीरा ने दरवाज़ा खोला और बाहर देखा। वहाँ कोई नहीं था, सिर्फ़ बारिश हो रही थी।").length, 2);
  assert.ok(
    pieces("Mr. Rao met Dr. Sen at the old harbour gate. They argued about the missing boat for an hour.")[0].endsWith(
      "gate.",
    ),
  );
  assert.ok(pieces("This one is a sentence. ".repeat(12).trim()).length <= 4);
});

const passages = [
  "The Bridge",
  "Mira ran to the gate.",
  "“Let me through!”",
  "“The gate is shut.”",
  "“Why is that?”",
  "“The river took the road.”",
].map((source, i) => ({ page: 1, source, heading: !i, dialogue: i > 1 }));
const cast = ["Narrator", "Narrator", "Mira", "Guard", "Mira", "Guard"].map((speaker) => ({ speaker, text: "" }));

test("a plan follows the book's order and only uses real words, real people and known actions", () => {
  const plan = planScene(
    [
      {
        starts: "anything at all here",
        turn: "The gate is shut.",
        pace: "quick",
        play: [
          { who: "Mira", action: "plead" },
          { who: "Mira", action: "tell" },
          { who: "Zoya", action: "ask" },
          { who: "Guard", action: "sing" },
        ],
      },
      { starts: "words not in the book", turn: "", pace: "slow", play: [] },
      {
        starts: "Why is that?",
        turn: "Let me through! now",
        pace: "wild",
        play: [{ who: "Guard", action: "confess" }, null],
      },
      { starts: "The gate is shut.", turn: "", pace: "slow", play: [{ who: "Guard", action: "refuse" }] },
    ],
    passages,
    cast,
    0,
    6,
  );
  assert.deepEqual(plan, [
    { from: 0, turn: 3, pace: "quick", play: [{ who: "Mira", action: "plead" }] },
    { from: 4, turn: undefined, pace: "steady", play: [{ who: "Guard", action: "confess" }] },
  ]);
  for (const bad of [undefined, null, "plan", {}, [], [null, 4], [{ starts: 1 }]])
    assert.deepEqual(planScene(bad, passages, cast, 0, 6), []);
});

const unit = (i, speaker, text) => ({ i, speaker, text, fixed: speaker !== "Narrator", cue: "natural", whole: true });
const units = [
  unit(0, "Guard", "The bridge is closed tonight."),
  unit(0, "Guard", "Nobody has crossed it since the storm."),
  unit(2, "Guard", "Take the lower road."),
  unit(3, "Mira", "It is flooded."),
];
const line = (id, to, speaker, text) => ({ id, to, speaker, text });
const read = (turns) =>
  parsePlay(units, {
    index: 0,
    finish_reason: "stop",
    message: { role: "assistant", content: JSON.stringify({ turns }) },
  });
const group = (turns, open = () => true) => {
  const { script, report } = read(turns);
  const echoes = goodEchoes(report.echoes ?? [], units, units);
  return { report, echoes, groups: arrange(units, units, script, report.joined ?? {}, echoes, open) };
};

test("lines of one person can be joined, and a bad join returns only those lines to the book", () => {
  const joined = [
    line(0, 2, "Guard", "The bridge is closed. Take the lower road."),
    line(3, 3, "Mira", "It's flooded."),
  ];
  let { report, groups } = group(joined);
  assert.equal(report.issue, null);
  assert.deepEqual(
    groups.map((g) => g.units),
    [[0, 1, 2], [3]],
  );
  ({ groups } = group(joined, (from, to) => from === to));
  assert.deepEqual(
    groups.map((g) => [g.units, !!g.draft]),
    [
      [[0, 1], false],
      [[2], false],
      [[3], true],
    ],
  );
  // Reaching over another person stops at that person.
  ({ groups } = group([line(0, 3, "Guard", "All of it.")]));
  assert.deepEqual(
    groups.map((g) => [g.units, !!g.draft]),
    [
      [[0, 1, 2], true],
      [[3], false],
    ],
  );
});

test("someone may break in with a word they just heard, in the middle of a speech", () => {
  const turns = (echo) => [
    line(0, 0, "Guard", "The bridge is closed."),
    echo,
    line(1, 1, "Guard", "Since the storm."),
    line(2, 2, "Guard", "Go around."),
    line(3, 3, "Mira", "It's flooded."),
  ];
  const { groups, echoes } = group(turns(line(0, 0, "Mira", "Closed?")));
  assert.deepEqual(echoes, [{ after: 0, speaker: "Mira", text: "Closed?" }]);
  assert.deepEqual(
    groups.map((g) => g.units),
    [[0], [1], [2], [3]],
  );
  for (const bad of [
    line(0, 0, "Mira", "But the bridge is always open"),
    line(0, 0, "Narrator", "Closed?"),
    line(0, 0, "Mira", "Closed: [gasps]"),
    line(2, 2, "Mira", "Around?"),
  ])
    assert.equal(group(turns(bad)).echoes.length, 0, bad.text);
  // Without an answer in between, two halves of one passage stay one breath.
  assert.deepEqual(group(turns(line(0, 0, "Guard", "x")).toSpliced(1, 1)).groups[0].units, [0, 1]);
});

test("split rows keep the book's text, page and order, and unknown words never get in", () => {
  const scene = [
    { page: 4, source: "The bridge is closed tonight. Nobody has crossed it since the storm.", dialogue: true },
    { page: 4, source: "said the guard." },
    { page: 5, source: "Take the lower road.", dialogue: true },
    { page: 5, source: "It is flooded.", dialogue: true },
  ];
  const directed = scene.map((p, i) => ({
    speaker: ["Guard", "Narrator", "Guard", "Mira"][i],
    text: p.source,
    ...(i === 1 && { say: "" }),
    age: i === 3 ? "teen" : "adult",
  }));
  const { groups } = group([
    line(0, 0, "Guard", "The bridge is closed."),
    line(0, 0, "Mira", "Closed?"),
    line(1, 2, "Guard", "Since the storm. Take the lower road."),
    line(3, 3, "Mira", "It's flooded."),
  ]);
  const spoken = groups.map((g) => ({ ...g, ...g.draft, adapted: true }));
  directed[0].intent = "confident";
  const rows = stageRows(scene, directed, units, spoken, [{ after: 0, speaker: "Mira", text: "Closed?" }]);
  assert.equal(rows[0].part.intent, "confident");
  assert.equal(rows[1].part.intent, undefined, "the listener must not inherit the guard's cue");
  assert.deepEqual(
    rows.map((r) => [r.from, r.part.speaker, r.part.say]),
    [
      [0, "Guard", "The bridge is closed."],
      [0, "Mira", "Closed?"],
      [0, "Guard", "Since the storm. Take the lower road."],
      [1, "Narrator", ""],
      [2, "Guard", ""],
      [3, "Mira", "It's flooded."],
    ],
  );
  assert.equal(rows[1].part.age, "teen");
  assert.equal(
    rows
      .map((r) => r.passage.source)
      .join(" ")
      .replace(/\s+/g, " "),
    scene.map((p) => p.source).join(" "),
  );
  assert.ok(
    !stageRows(scene, directed, units, spoken, [{ after: 0, speaker: "Mira", text: "Dangerous?" }]).some(
      (r) => r.part.say === "Dangerous?",
    ),
  );
  const moved = moveNotes(
    [
      { source: 0, at: 0, evidence: "crossed it since the storm" },
      { source: 3, at: 3, evidence: "It is flooded" },
      { source: 0, at: 3, until: 3, evidence: "The bridge is closed" },
    ].map((n) => ({ ...n, source: n.source + 10, at: n.at + 10, until: n.until && n.until + 10 })),
    rows,
    10,
  );
  assert.deepEqual(
    moved.map((n) => [n.source, n.at, n.until]),
    [
      [12, 12, undefined],
      [15, 15, undefined],
      [10, 15, 15],
    ],
  );
});

test("a line can be cut off by the next person, but not lose its meaning", () => {
  const slots = [unit(0, "Mira", "I never opened the blue cupboard, I promise you."), unit(1, "Guard", "You did.")];
  const check = (text, list = slots) => {
    const why = {};
    checkScript(
      list,
      [
        { speaker: "Mira", text },
        { speaker: "Guard", text: "You did." },
      ],
      "en",
      why,
    );
    return why[0];
  };
  assert.equal(check("I never opened the blue cupboard, I—"), undefined);
  assert.equal(check("I never—"), "cut_short");
  assert.equal(
    check("I never opened the blue cupboard, I—", [slots[0], { ...slots[1], speaker: "Mira" }]),
    "cut_short",
  );
  assert.equal(
    beat([{ speaker: "Mira", say: "I never—" }, { speaker: "Guard" }], [{ source: "a" }, { source: "b" }], 0, 1),
    0,
  );
});

test("a whole book plays with splits, survives saving halfway, and keeps its text", async () => {
  const old = globalThis.fetch;
  const text = Array.from(
    { length: 6 },
    (_, c) =>
      `Chapter ${c + 1}\n\nMira stood at the gate in the rain.\n\n${speech} said Hale.\n\n"Is there no other way at all?" asked Mira.\n\n"There is the ferry. It leaves at dawn from the old stone pier. Do not be late for it." said Hale.\n\nMira counted her coins twice.`,
  ).join("\n\n");
  const prompts = [];
  globalThis.fetch = async (url, options) => {
    if (url === "/api/narrate") {
      const r = await POST(new Request("http://localhost/api/narrate", options));
      assert.equal(r.status, 200);
      return r;
    }
    const body = JSON.parse(options.body),
      schema = body.response_format.json_schema,
      user = body.messages[1].content;
    let content;
    if (schema.name === "play") {
      const prompt = JSON.parse(user);
      prompts.push(prompt);
      const turns = prompt.turns.flatMap(({ id, place, source: t, speaker = place.slice(place.indexOf(" ") + 1) }) => [
        { id, to: id, speaker, text: t.replace(/["“”]/g, "") },
        ...(t.includes("closed tonight") ? [{ id, to: id, speaker: "Mira", text: "Closed?" }] : []),
      ]);
      content = { turns };
    } else if (schema.name === "memory") {
      content = {
        bond: [],
        goal: [
          {
            text: "Mira must catch the ferry.",
            about: ["Mira"],
            knows: ["Mira"],
            evidence: "It leaves at dawn from the old stone pier.",
          },
        ],
        conflict: [],
        secret: [],
        resolved: [],
        plan: [
          {
            starts: "x",
            turn: "The bridge is closed tonight.",
            pace: "quick",
            play: [{ who: "Mira", action: "press" }],
          },
        ],
      };
    } else {
      const lines = Object.keys(schema.schema.properties.speakers.properties);
      const full = messagesText(body);
      content = {
        genre: "fiction",
        speakers: Object.fromEntries(
          lines.map((id) => [id, new RegExp("\\[" + id + '\\] ["“]Is there').test(full) ? "Mira" : "Hale"]),
        ),
        cast: [
          { name: "Mira", aliases: [], age: "teen", tone: "bold", voiceHint: "female" },
          { name: "Hale", aliases: [], age: "adult", tone: "calm", voiceHint: "male" },
        ],
      };
    }
    return Response.json({
      id: "x",
      object: "chat.completion",
      created: 1,
      model: body.model,
      choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(content) } }],
    });
  };
  let scene = "";
  const messagesText = (body) => {
    const t = body.messages[1].content;
    if (t.includes("Scene to perform")) scene = t;
    return scene || t;
  };
  const warn = console.warn;
  console.warn = () => {};
  try {
    let book = await extractStory(new File([text], "b.txt"), "en", signal);
    book.stage = true;
    const flat = (b) =>
      b.passages
        .map((p) => p.source)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    const original = flat(book),
      shown = book.passages,
      count = shown.length;
    while (book.parts.length < book.passages.length) {
      const done = book.parts.length,
        before = structuredClone(book.parts);
      book.clips = Array(done).fill(new Blob());
      await prepareScene(book, "offline", signal);
      assert.deepEqual(book.parts.slice(0, done), before);
      const { clips, ...saved } = book;
      book = { ...structuredClone(saved), clips };
    }
    assert.equal(shown.length, count);
    assert.equal(flat(book), original);
    assert.equal(book.parts.length, book.passages.length);
    const echo = book.parts.findIndex((p) => p.say === "Closed?");
    assert.ok(echo > 0);
    assert.equal(book.parts[echo].speaker, "Mira");
    assert.ok(book.parts.filter((p) => p.say === "Closed?").length >= 2);
    assert.ok(
      book.memory.notes.length && book.memory.notes.every((n) => book.passages[n.source].source.includes("dawn")),
    );
    assert.equal(book.memory.read, book.passages.length);
    assert.equal(prompts[0].plan[0].pace, "quick");
  } finally {
    globalThis.fetch = old;
    console.warn = warn;
  }
});
