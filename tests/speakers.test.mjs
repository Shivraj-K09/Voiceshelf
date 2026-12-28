// node --experimental-strip-types --test scripts/scene.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { resolveScene, sceneRequest, vote } from "../lib/play/speakers.ts";
import { POST } from "../app/api/narrate/route.ts";

function run(sources, speakers, cast = [], memory = []) {
  const passages = sources.map((source) => (typeof source === "string" ? { source } : source));
  const request = sceneRequest(passages, [], memory);
  const lines = request.lines.map((text, i) => ({ text, speaker: speakers[i] ?? "" }));
  return resolveScene(request, { cast, lines }, memory);
}

test("prose, quote tags and split speech keep original words and roles", () => {
  const words = ["Ravi frowned.", '"Turn left,"', "said Isha,", '"then right."'];
  const { output } = run(words, ["Ravi", "Ravi", "Isha", "Ravi"]);
  assert.deepEqual(
    output.map((p) => p.text),
    words,
  );
  assert.deepEqual(
    output.map((p) => p.speaker),
    ["Narrator", "Isha", "Narrator", "Isha"],
  );
});

test("aliases and titles resolve to the same saved person across scenes", () => {
  const first = run(
    ["Inspector Nina Das was called Nin.", '"Wait."'],
    ["", "Nin"],
    [{ name: "Nina Das", aliases: ["Nin"] }],
  );
  const saved = structuredClone(first.registry);
  const second = run(['"Stop!"', "said Inspector Nina Das.", '"Now."'], ["Ravi", "", "Nin"], [], saved);
  assert.deepEqual(
    second.output.map((p) => p.speaker),
    ["Nina Das", "Narrator", "Nina Das"],
  );
  assert.equal(second.registry.length, 1);
  assert.deepEqual(saved, first.registry);
});

test("unresolved roles never become cast entries", () => {
  for (const speaker of ["unknown", "Nobody", "Narrary", "Narr{er}", "Isha and Ravi", "Imaginary", "window"]) {
    const { registry, output } = run(
      ["Nobody saw Isha and Ravi near the window.", '"Hello!"'],
      ["", speaker],
      [{ name: speaker, aliases: [] }],
    );
    assert.deepEqual(registry, []);
    assert.equal(output[1].speaker, "Narrator");
  }
});

test("long quotes can continue over a batch boundary", () => {
  const memory = [{ name: "Ana", aliases: [] }];
  const request = sceneRequest(
    [{ source: '"First' }, { source: 'second."', dialogue: true }],
    [{ speaker: "Ana", text: '"First' }],
    memory,
  );
  const { output } = resolveScene(request, { cast: [], lines: [{ speaker: "", text: 'second."' }] }, memory);
  assert.equal(output[0].speaker, "Ana");
});

test("lookahead stops work at the next chapter without losing its opening", () => {
  const request = sceneRequest(
    ["Chapter 2", "Rain fell.", '"Run!"', "Chapter 3", "The morning"].map((source) => ({ source })),
    [],
    [],
  );
  assert.equal(request.lines.length, 3);
  assert.equal(request.ahead[0], "Chapter 3");
  assert.deepEqual(request.dialogue, [2]);
});

test("a direct greeting and interrupted replies use existing speakers", () => {
  const people = [
    { name: "Dara", aliases: [] },
    { name: "Sam", aliases: [] },
  ];
  const { output } = run(
    ["Dara looked at Sam. Sam stared at Dara.", '"Are you-"', '"No."', '"But-"', '"No!"'],
    ["", "Sam", "Sam", "Sam", "Sam"],
    [],
    people,
  );
  assert.deepEqual(
    output.slice(1).map((p) => p.speaker),
    ["Dara", "Sam", "Dara", "Sam"],
  );
});

test("a unique earlier recording can be resolved beyond the context window", () => {
  const text = '"Last orders for lunch!"';
  const lines = [text, ...Array(15).fill("The wind blew."), text];
  const request = sceneRequest(
    lines.map((source) => ({ source })),
    lines.slice(0, -1).map((text, i) => ({ text, speaker: i ? "Narrator" : "Ada" })),
    [],
  );
  const { output } = resolveScene(request, { cast: [], lines: [{ speaker: "", text }] }, [
    { name: "Ada", aliases: [] },
  ]);
  assert.equal(output[0].speaker, "Ada");
});

test("a duet uses two existing actors, never a new combined identity", () => {
  const people = [
    { name: "Anya", aliases: [] },
    { name: "Dr Omar", aliases: ["Omar"] },
  ];
  const { output, registry } = run(['"Here!"', "said Anya and Omar together."], ["Anya and Omar", "Omar"], [], people);
  assert.equal(output[0].speaker, "Anya");
  assert.equal(output[0].partner, "Dr Omar");
  assert.equal(output[1].speaker, "Narrator");
  assert.equal(registry.length, 2);
});

test("a tagged answer does not steal the next question", () => {
  const { output } = run(
    ['"When?"', "asked Tam.", '"Tomorrow,"', "said Jules.", '"Where?"'],
    ["Tam", "", "Jules", "", "Jules"],
  );
  assert.equal(output[4].speaker, "Tam");
});

test("a speaking object points to the person heard through it across scenes", () => {
  const first = run(["A voice from the radio broke the silence.", '"Hello!"', "said Astrid."], ["", "Astrid", ""]);
  const next = run(['"Are you there?"', "said the radio."], ["radio", ""], [], structuredClone(first.registry));
  assert.equal(next.output[0].speaker, "Astrid");
  assert.equal(next.registry.length, 1);
});

test("a repeated recording may add words without changing the actor", () => {
  const { output } = run(
    ['"Put the lantern down!"', "said Finn.", "The recording played again.", '"Put the lantern down! I smell smoke."'],
    ["Finn", "", "", "unknown"],
  );
  assert.equal(output[3].speaker, "Finn");
});

test("a direct clarification returns to the other speaker", () => {
  const { output } = run(
    ['"Someone is outside."', '"Did you see him?"', "asked Alma.", '"Who?"'],
    ["Kai", "Alma", "", "Alma"],
    [{ name: "Kai", aliases: [] }],
    [{ name: "Kai", aliases: [] }],
  );
  assert.equal(output[3].speaker, "Kai");
});

test("a grandparent keeps one voice whether the short or full name is proposed first", () => {
  const people = [
    { name: "Rose", aliases: [] },
    { name: "Grandma Rose", aliases: ["Rose"] },
  ];
  for (const cast of [people, [...people].reverse()]) {
    const { output } = run(
      ["Grandma Rose waved.", '"Hi!"', "Rose laughed.", '"Hello!"'],
      ["", "Grandma Rose", "", "Rose"],
      cast,
    );
    assert.equal(output[1].speaker, output[3].speaker);
    assert.notEqual(output[1].speaker, "Narrator");
  }
});

test("one person under two labels is one voter's choice, not two", () => {
  const people = (...cast) => cast.map(([name, ...aliases]) => ({ name, aliases }));
  const answers = [
    { cast: people(["Kabir", "Boy"], ["Leela"]), speakers: { 0: "Boy", 1: "Leela" } },
    { cast: people(["Leela"]), speakers: { 0: "Leela", 1: "Leela" } },
    { cast: people(["Kabir"], ["Leela"]), speakers: { 0: "Kabir", 1: "Kabir" } },
  ];
  assert.deepEqual(vote(answers, [0, 1]).speakers, { 0: "Kabir", 1: "Leela" });
  // Two different boys in one story: do not guess which one was meant.
  const two = [{ cast: people(["Kabir", "boy"], ["Arun", "boy"]), speakers: { 0: "boy" } }];
  assert.equal(vote(two, [0]).speakers[0], "boy");
});

test("casting uses agreement across analyses and leaves tied evidence unresolved", () => {
  const response = (age, tone, voiceHint) => ({
    cast: [{ name: "Robin", aliases: [], age, tone, voiceHint }],
    speakers: { 0: "Robin" },
  });
  const first = response("adult", "calm", "male");
  const other = response("teen", "bold", "female");
  for (const answers of [
    [first, other, other],
    [other, other, first],
  ]) {
    const { cast } = vote(answers, [0]);
    assert.ok(cast.every((p) => p.age === "teen" && p.tone === "bold" && p.voiceHint === "female"));
  }
  const tied = vote([first, other], [0]);
  assert.ok(tied.cast.every((p) => p.age === "unknown" && p.tone === "neutral" && p.voiceHint === "unknown"));
});

test("quotes in one paragraph stay together, and a name that was only mentioned does not speak", () => {
  const people = [
    { name: "Omar", aliases: [], voiceHint: "male" },
    { name: "Lila", aliases: [], voiceHint: "female" },
    { name: "Uncle Dev", aliases: [], voiceHint: "male" },
  ];
  const line = (source, opens) => ({ source, ...(opens && { opens }) });
  const { output } = run(
    [
      line("Omar and Lila saw Uncle Dev leave.", true),
      line("“A boat!”", true),
      line("said Omar."),
      line("“Look there.”"),
      line("“Is it ours?”", true),
      line("said Lila."),
      line("“I cannot see.”"),
      line("“They tell me,”", true),
      line("Uncle Dev would say,"),
      line("“that boats come home.”"),
      line("Perhaps Uncle Dev had told him; but he said to Lila,", true),
      line("“It is ours.”"),
      line("“Yes,” she thought.", true),
    ],
    ["", "Omar", "", "Lila", "Lila", "", "Omar", "Lila", "", "Lila", "", "Omar", "Lila"],
    people,
    people,
  );
  assert.deepEqual(
    [1, 3, 4, 6, 7, 9, 11].map((i) => output[i].speaker),
    ["Omar", "Omar", "Lila", "Lila", "Uncle Dev", "Uncle Dev", "Omar"],
  );
});

test("a voice heard from far away belongs to the person it names", () => {
  const people = ["Omar", "Lila"].map((name) => ({ name, aliases: [] }));
  const { output } = run(
    ["Omar sat still. A cry came from the hill, the voice of Lila calling:", "“Come home!”"],
    ["", "Omar"],
    people,
    people,
  );
  assert.equal(output[1].speaker, "Lila");
});

test("Prism settles a line only when it is sure and the text does not say, and the show goes on without it", async () => {
  const lines = ["Omar and Lila waited.", "“Listen.”", "“A boat!”", "said Omar.", "“At last.”"];
  const dialogue = [1, 2, 4];
  const known = ["Omar", "Lila"].map((name) => ({ name, aliases: [] }));
  const old = globalThis.fetch;
  let asked, down;
  globalThis.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    if (!String(url).includes("systemone")) {
      const answer = { genre: "fiction", cast: known, speakers: { 1: "Omar", 2: "Omar", 4: "Omar" } };
      return Response.json({
        id: "x",
        object: "chat.completion",
        created: 1,
        model: "x",
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(answer) } }],
      });
    }
    asked = body;
    if (down) return new Response("{}", { status: 503 });
    const pick = (p) => ({ type: "choice", choice: "Lila", confidence: p, probabilities: { Lila: p, Omar: 1 - p } });
    return Response.json({ model: "sarvam-prism", answers: { 1: pick(0.97), 2: pick(0.99), 4: pick(0.7) }, usage: {} });
  };
  try {
    const cast = async () => {
      const body = { key: "offline", language: "en", lines, dialogue, known, context: [], ahead: [] };
      const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }));
      const request = sceneRequest(
        lines.map((source) => ({ source })),
        [],
        known,
      );
      return resolveScene(request, await response.json(), known).output.map((p) => p.speaker);
    };
    const speakers = await cast();
    assert.deepEqual(Object.keys(asked.questions), ["1", "2", "4"]);
    assert.deepEqual(Object.keys(asked.questions[1].criteria), ["Omar", "Lila", "someone else"]);
    assert.equal(speakers[1], "Lila", "sure, and nothing in the text says otherwise");
    assert.equal(speakers[2], "Omar", "the text says so");
    assert.equal(speakers[4], "Omar", "70% is not sure enough");
    down = true;
    assert.deepEqual((await cast())[2], "Omar");
  } finally {
    globalThis.fetch = old;
  }
});
