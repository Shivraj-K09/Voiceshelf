// bun test scripts/narration.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { splitPage, extractStory } from "../lib/books/read-book.ts";
import { nextClip, prepareStep, nextStep } from "../lib/play/prepare.ts";
import { beat, delivery, direct } from "../lib/play/narrator.ts";
import { resolveScene, sceneReading, sceneRequest, shelfAt, vote } from "../lib/play/speakers.ts";

const split = (text) => splitPage(text, 1).map((p) => (p.dialogue ? "* " : "") + p.source);

test("apostrophes do not end speech in single quotes", () => {
  assert.deepEqual(split("‘Don’t go,’ said Mira. ‘It’s late.’"), ["* ‘Don’t go,’", "said Mira.", "* ‘It’s late.’"]);
  assert.deepEqual(split("'Don't go,' said Mira. 'It's late.'"), ["* 'Don't go,'", "said Mira.", "* 'It's late.'"]);
  assert.deepEqual(split("‘The boys’ hats are gone,’ said Tom."), ["* ‘The boys’ hats are gone,’", "said Tom."]);
  assert.deepEqual(split("‘Get ’em!’ he cried."), ["* ‘Get ’em!’", "he cried."]);
  assert.deepEqual(split("'Get 'em!' he cried."), ["* 'Get 'em!'", "he cried."]);
  assert.deepEqual(split("‘She said “no,” and left,’ said Tom."), ["* ‘She said “no,” and left,’", "said Tom."]);
});

test("narration keeps its apostrophes and double quotes split as before", () => {
  assert.deepEqual(split("'Twas late. The dogs' bowls were empty. He said, 'Go.'"), [
    "'Twas late. The dogs' bowls were empty. He said,",
    "* 'Go.'",
  ]);
  assert.deepEqual(split("Mira’s coat wasn’t dry."), ["Mira’s coat wasn’t dry."]);
  assert.deepEqual(split("“He said ‘go,’ so I’m off,” said Mira."), ["* “He said ‘go,’ so I’m off,”", "said Mira."]);
  assert.deepEqual(split('"Don\'t!" said Hale. Then he left.'), ['* "Don\'t!"', "said Hale. Then he left."]);
});

test("speech tags work the same in single and double quotes", () => {
  const speakers = (text) => {
    const passages = splitPage(text, 1);
    const request = sceneRequest(passages, [], []);
    const { output } = resolveScene(
      request,
      { cast: [], lines: request.lines.map((text) => ({ text, speaker: "" })) },
      [],
    );
    assert.deepEqual(
      output.map((p) => p.text),
      passages.map((p) => p.source),
    );
    return output.map((p) => p.speaker);
  };
  const double = "“Don’t go,” said Mira, “not yet.” “Why?” asked Hale.";
  const single = double.replace(/“/g, "‘").replace(/”/g, "’");
  assert.deepEqual(speakers(single), ["Mira", "Narrator", "Mira", "Hale", "Narrator"]);
  assert.deepEqual(speakers(single), speakers(double));
});

const shelf = (speakers, headings = {}) => {
  const names = ["Narrator", ...new Set(speakers.filter((name) => name !== "Narrator"))];
  const parts = speakers.map((speaker) => ({ speaker }));
  const passages = speakers.map((_, i) => ({ source: headings[i] ?? "Words." }));
  return speakers.map((_, i) => shelfAt(names, parts, passages, i).join());
};

test("a conversation with narration never moves the shelf", () => {
  const talk = Array.from({ length: 10 }, () => ["Mira", "Narrator", "Hale", "Narrator"]).flat();
  const seen = shelf(["Narrator", ...talk]);
  assert.deepEqual([...seen.slice(0, 4)], ["Narrator", "Mira", "Mira", "Mira,Hale"]);
  assert.equal(new Set(seen.slice(3)).size, 1);
});

test("narration and silent continuations keep the current cast until a scene break", () => {
  const names = ["Narrator", "Mira", "Hale"];
  const parts = [
    { speaker: "Mira", partner: "Hale" },
    ...Array(30).fill({ speaker: "Narrator" }),
    ...Array(30).fill({ speaker: "Mira", say: "" }),
    { speaker: "Hale" },
  ];
  const passages = parts.map(() => ({ source: "The rain kept falling." }));
  assert.deepEqual(shelfAt(names, parts, passages, parts.length - 1), ["Mira", "Hale"]);
  passages[30].heading = true;
  assert.deepEqual(shelfAt(names, parts, passages, parts.length - 1), ["Hale"]);
});

test("people keep their order, leave after a long silence and at a new chapter", () => {
  const quiet = shelf(["Mira", "Hale", ...Array(30).fill("Hale"), "Mira"]);
  assert.equal(quiet[23], "Mira,Hale");
  assert.equal(quiet[24], "Hale");
  assert.equal(quiet.at(-1), "Mira,Hale");
  assert.deepEqual(shelf(["Mira", "Narrator", "Narrator", "Hale"], { 1: "Chapter 2" }), [
    "Mira",
    "Narrator",
    "Narrator",
    "Hale",
  ]);
});

const play = (text, speakers) => {
  const passages = splitPage(text, 1);
  let k = 0;
  const parts = passages.map((p) => ({ speaker: p.dialogue ? speakers[k++] : "Narrator", text: p.source }));
  return {
    parts,
    passages,
    read: direct(parts, passages)
      .filter((p) => p.speaker === "Narrator")
      .map((p) => p.say ?? p.text),
  };
};

test("the narrator skips speech tags and small gestures, including first turns", () => {
  const { read } = play(
    "“Hi,” said Mira. “Hello,” said Hale. “Cold night.” Mira nodded. “Very,” she said quietly, “too cold.” “Go in,” said Hale. The door slammed.",
    ["Mira", "Hale", "Hale", "Mira", "Mira", "Hale"],
  );
  assert.deepEqual(read, ["", "", "", "", "The door slammed."]);
});

test("the narrator keeps news, answers and lines it had to read itself", () => {
  const talk = "“One,” said Mira. “Two,” said Hale. ";
  const kept = (text, speakers) => play(talk + text, ["Mira", "Hale", ...speakers]).read.slice(2);
  assert.deepEqual(kept("“Anyone?” Nobody answered. “Fine.”", ["Mira", "Mira"]), ["Nobody answered."]);
  assert.deepEqual(kept("“Coming?” Hale nodded. “Good.”", ["Mira", "Mira"]), ["Hale nodded."]);
  assert.deepEqual(kept("“Ready?” Hale replied that he was not. “Oh.”", ["Mira", "Mira"]), [
    "Hale replied that he was not.",
  ]);
  assert.deepEqual(kept("“Who?” said Hale.", ["Narrator"]).at(-1), "said Hale.");
});

test("audio that already exists is skipped whole or left alone", () => {
  const { parts, passages } = play("“Hi,” said Mira. “Yes,” said Mira. The lamp died. “Oh!” cried Mira.", [
    "Mira",
    "Mira",
    "Mira",
  ]);
  assert.deepEqual(
    direct(parts, passages).map((p) => p.say),
    ["\u201cHi. Yes,\u201d", "", "", "The lamp died.", undefined, ""],
  );
  assert.deepEqual(
    direct(parts, passages, 6).map((p) => p.say),
    [undefined, "", undefined, undefined, undefined, ""],
  );
});

test("three answers settle on the speaker most agree on", () => {
  const answers = ["Joseph", "Kabir", "Joseph Pinto"].map((name) => ({ cast: [], speakers: { 1: name } }));
  assert.equal(vote(answers, [1]).speakers[1], "Joseph Pinto");
  assert.equal(vote([{ cast: [], speakers: {} }, answers[1]], [1]).speakers[1], "Kabir");
});

test("a couple with one surname stays two people, and reported speech is not a tag", () => {
  const passages = splitPage(
    "Mr. Bennet and Mrs. Bennet were home. “It is let,” said Mrs. Bennet. Mr. Bennet replied that he had not heard. “But it is,” returned she; “at last.” “Who has it?” said Mr. Bennet.",
    1,
  );
  const request = sceneRequest(passages, [], []);
  const person = (name, voiceHint) => ({ name, aliases: [], voiceHint });
  const lines = request.lines.map((text, i) => ({ text, speaker: passages[i].dialogue ? "Mr. Bennet" : "" }));
  const { output } = resolveScene(
    request,
    { cast: [person("Mr. Bennet", "male"), person("Mrs. Bennet", "female")], lines },
    [],
  );
  assert.deepEqual(
    output.filter((_, i) => passages[i].dialogue).map((p) => p.speaker),
    ["Mrs. Bennet", "Mrs. Bennet", "Mrs. Bennet", "Mr. Bennet"],
  );
});

test("titles stand alone and long prose is cut after a sentence", () => {
  assert.deepEqual(
    splitPage("The Lost\nThursday", 1).map((p) => [p.source, p.heading]),
    [["The Lost Thursday", true]],
  );
  const story = "Leela waited by the door for Mr. Pinto. ".repeat(9).trim();
  const [title, ...prose] = splitPage(`2. The voice in the cupboard\n${story}`, 3);
  assert.deepEqual([title.source, title.heading], ["2. The voice in the cupboard", true]);
  assert.ok(prose.length > 1 && prose.every((p) => p.source.endsWith("Pinto.") && !p.heading));
  assert.equal(
    splitPage("He left in\n1912. She stayed.", 2).some((p) => p.heading),
    false,
  );
});

test("a sentence split by its tag is spoken in one breath", () => {
  const { parts, passages } = play("“Hi,” said Mira. “Don’t go,” said Mira, “not yet.” “Fine.”", [
    "Mira",
    "Mira",
    "Mira",
    "Hale",
  ]);
  assert.deepEqual(
    direct(parts, passages).map((p) => p.say),
    [undefined, "", "“Don’t go, not yet.”", "", "", undefined],
  );
});

test("a new sentence after the tag keeps its full stop", () => {
  const { parts, passages } = play("“Hi,” said Mira. “One more,” said Mira. “Dad likes it.”", ["Mira", "Mira", "Mira"]);
  assert.equal(direct(parts, passages)[2].say, "“One more. Dad likes it.”");
});

test("voices act the tags, and pauses follow the scene", () => {
  const { parts, passages } = play(
    "“Shh,” she whispered. “What?” he shouted. “Nothing.” The clock stopped. “Wait—” “No.”",
    ["Mira", "Hale", "Mira", "Mira", "Hale"],
  );
  const loud = (i) => delivery(parts, passages, i).loudness;
  assert.ok(loud(0) < 1 && loud(2) > 1 && loud(4) === 1 && loud(5) === 1);
  assert.equal(beat(parts, passages, 6, 7), 0);
  assert.ok(beat(parts, passages, 4, 5) > beat(parts, passages, 2, 4));
  assert.ok(beat(parts, [{ source: "End." }, { source: "2. Next", heading: true }], 0, 1) > 1000);
});

test("a correction after unanswered dialogue survives a split quote and a quiet gesture", () => {
  const passages = splitPage(
    '"Did he hear it?" Nobody answered. "I wrote the song. I sang the words. ' +
      "I thought he heard the end. ".repeat(8) +
      'And then it went quiet." He looked down at his shoes. "I miss him."',
    2,
  );
  const scene = sceneRequest(passages, [], []);
  const cast = ["Ravi", "Ben"].map((name) => ({ name, aliases: [], voiceHint: "male" }));
  const lines = scene.lines.map((text, i) => ({ text, speaker: i ? "Ben" : "Ravi", reading: "hurt" }));
  const { output } = resolveScene(scene, { cast, lines }, cast);
  assert.ok(scene.dialogue.length >= 4);
  for (const i of scene.dialogue) assert.equal(output[i].speaker, "Ravi");
  assert.deepEqual(
    output.map((p) => p.text),
    scene.lines,
  );
  assert.equal(direct(output, passages).at(-2).say, undefined);
  assert.equal(output.at(-1).reading, "hurt");
  assert.match(sceneRequest([...passages, { source: "Later." }], output, cast).context.at(-1), /^Ravi: .*hurt/);
});

test("identical words take direction from context while a chapter heading stays neutral", () => {
  const line = { source: '"You came."', dialogue: true };
  const read = (reading) => delivery([{ speaker: "Mira", reading }], [line], 0);
  assert.ok(read("hurt").pace < read("delighted").pace);
  assert.deepEqual(read(undefined), read("natural"));
  assert.equal(delivery([{ speaker: "Narrator", reading: "urgent" }], [{ ...line, heading: true }], 0).pace, 0.9);
});

test("preparation keeps direction after resume and never renders skipped tags", async () => {
  const previous = globalThis.fetch;
  const audio = globalThis.Audio;
  const signal = new AbortController().signal;
  const source = '"Hi," said Mira. "One more," said Mira. "Dad likes it."';
  const book = await extractStory(new File([source], "test.txt"), "en", signal);
  const recorded = [];
  let analyses = 0;
  try {
    globalThis.Audio = class {
      duration = 1;
      set src(value) {
        if (value) queueMicrotask(() => this.onloadedmetadata());
      }
    };
    globalThis.fetch = async (_, options) => {
      const payload = JSON.parse(options.body);
      if (payload.lines) {
        analyses++;
        return Response.json({
          cast: [{ name: "Mira", aliases: [] }],
          lines: payload.lines.map((text, i) => ({
            text,
            speaker: payload.dialogue.includes(i) ? "Mira" : "Narrator",
            reading: i === 2 ? "hurt" : "natural",
          })),
        });
      }
      recorded.push(payload);
      return new Response(new Blob(["test"]));
    };
    await nextClip(book, "placeholder", signal);
    const resumed = structuredClone(book);
    while (resumed.clips.length < resumed.passages.length) await nextClip(resumed, "placeholder", signal);
    assert.equal(analyses, 1);
    assert.equal(recorded.length, 2);
    assert.equal(recorded[1].text, "One more. Dad likes it.");
    assert.equal(recorded[0].voice, recorded[1].voice);
    assert.ok(recorded[1].pace < recorded[0].pace);
    assert.deepEqual(resumed.durations, [1, 0, 1, 0, 0]);
    assert.equal(resumed.parts[2].reading, "hurt");
  } finally {
    globalThis.fetch = previous;
    if (audio) globalThis.Audio = audio;
    else delete globalThis.Audio;
  }
});

test("a whispered warning shapes the narrator too, without leaking into unrelated prose", () => {
  const passages = splitPage('"Get down!" whispered Lina. The gate swung open. "Why?" asked Ben.', 2);
  const original = passages.map((p, i) => ({
    speaker: p.dialogue ? (i ? "Ben" : "Lina") : "Narrator",
    text: p.source,
    reading: i ? "natural" : "urgent",
  }));
  const result = direct(original, passages);
  assert.deepEqual(
    result.map((p) => p.reading),
    ["hushed", "hushed", "natural", "natural"],
  );
  assert.equal(original[0].reading, "urgent");
  assert.ok(delivery(result, passages, 1).loudness < 1);
  assert.ok(beat(result, passages, 0, 1) < 200);
  assert.equal(direct(original, passages, 2)[0].reading, "urgent");
});

test("a single warning is joined across a skipped attribution without swallowing a reply", () => {
  const { parts, passages } = play("“Hello!” “Wait!” she screamed. “The bridge!” “Why?”", [
    "Mira",
    "Mira",
    "Mira",
    "Hale",
  ]);
  const directed = direct(
    parts.map((p) => ({ ...p, reading: "urgent" })),
    passages,
  );
  assert.equal(directed[1].say, "“Wait! The bridge!”");
  assert.equal(directed[3].say, "");
  assert.equal(directed[4].say, undefined);
  assert.ok(delivery(directed, passages, 1).pace > 1.05);
});

test("disputed readings need support from nearby lines", () => {
  const answers = [{}, { readings: { 0: "natural" } }, { readings: { 0: "urgent" } }];
  assert.equal(sceneReading(answers, 0), "natural");
  assert.equal(sceneReading(answers, 0, "urgent"), "urgent");
  assert.equal(sceneReading([...answers, answers[1]], 0, "urgent"), "natural");
  assert.equal(sceneReading(answers, 1), "natural");
});

test("keep actions and clues while skipping a repeated name", () => {
  const { read } = play(
    '"Hi," said Mira. "Run!" Mira shouted and pulled the lever. "Now!" said Mira. The door opened.',
    ["Mira", "Mira", "Mira"],
  );
  assert.deepEqual(read, ["", "Mira shouted and pulled the lever.", "The door opened."]);
});

test("connected speech stays together unless the feeling, page or partner changes", () => {
  const { parts, passages } = play('"Hello." she said. "Stay here."', ["Mira", "Mira"]);
  assert.equal(direct(parts, passages)[0].say, '"Hello. Stay here."');
  assert.equal(direct(parts, passages, 1)[2].say, undefined);
  for (const change of [{ partner: "Hale" }, { reading: "hurt" }]) {
    assert.equal(direct([parts[0], parts[1], { ...parts[2], ...change }], passages)[2].say, undefined);
  }
  passages[2].page++;
  assert.equal(direct(parts, passages)[2].say, undefined);
});

test("a long thought stays whole and the next sentence still starts on its own", () => {
  const line = "The river " + "flowed past the boats and ".repeat(14) + "vanished.";
  assert.deepEqual(
    splitPage(line + " Then it returned.", 2).map((p) => p.source),
    [line, "Then it returned."],
  );
});

test("a shortened name skips a tag only when the cast makes it clear", () => {
  const { parts, passages } = play('"Hello." "No!" Rose yelled. "Stop!" "Why?"', [
    "Grandma Rose",
    "Grandma Rose",
    "Grandma Rose",
    "Mira",
  ]);
  assert.equal(direct(parts, passages)[1].say, '"No! Stop!"');
  parts[4].speaker = "Aunt Rose";
  assert.equal(direct(parts, passages)[2].say, undefined);
});

test("an actor's first reply needs no introduction, including roles with articles", () => {
  const { parts, passages } = play(
    'The gate opened. "Come in," replied the Dog. "Why?" asked the Wolf. "Dinner," answered the House Dog. The gate shut.',
    ["House Dog", "Wolf", "House Dog"],
  );
  for (const count of [0, parts.length]) {
    const turns = direct(parts, passages, count).filter((p) => p.say !== "");
    assert.deepEqual(
      turns.map((p) => p.speaker),
      ["Narrator", "House Dog", "Wolf", "House Dog", "Narrator"],
    );
    assert.equal(
      turns.at(-1).say ?? turns.at(-1).text,
      count ? "answered the House Dog. The gate shut." : "The gate shut.",
    );
  }
});

test("keep the direction in the actor's delivery, and keep the visible action audible", () => {
  const { parts, passages } = play('The guard whispered: "Stay here." He locked the door.', ["Guard"]);
  const directed = direct(parts, passages);
  assert.equal(directed[0].say, "");
  assert.equal(directed[1].reading, "hushed");
  assert.equal(directed[2].say, undefined);
});

test("a role shared by two actors is ambiguous", () => {
  const { read } = play('"Here," said the guard. "Where?"', ["North Guard", "South Guard"]);
  assert.deepEqual(read, ["said the guard."]);
});

test("stage scripts preserve the book, validate roles and survive resume without another writing pass", async () => {
  const original = globalThis.fetch;
  const audio = globalThis.Audio;
  const signal = new AbortController().signal;
  try {
    globalThis.Audio = class {
      duration = 1;
      set src(value) {
        if (value) queueMicrotask(() => this.onloadedmetadata());
      }
    };
    for (const mode of ["stage", "wrong actor", "missing", "original"]) {
      const book = await extractStory(
        new File(['"Hello!" said Mira. "Goodbye!" said Hale.'], "test.txt"),
        "en",
        signal,
      );
      book.stage = mode !== "original";
      let requests = 0,
        remembered = 0;
      const spoken = [];
      globalThis.fetch = async (_, options) => {
        const data = JSON.parse(options.body);
        if (data.lines)
          return Response.json({
            cast: ["Mira", "Hale"].map((name) => ({ name, aliases: [] })),
            lines: data.lines.map((text, i) => ({
              text,
              speaker: data.dialogue.includes(i) ? (i ? "Hale" : "Mira") : "Narrator",
              reading: "natural",
            })),
          });
        if (data.turns) {
          requests++;
          return Response.json({
            script:
              mode === "missing"
                ? null
                : data.turns.map((turn, i) => ({
                    speaker: mode === "wrong actor" ? "Mira" : turn.speaker,
                    reading: "warm",
                    text: i ? "Goodbye for now." : "Hello there!",
                  })),
          });
        }
        if (data.remember) {
          remembered++;
          return new Response(null, { status: 502 });
        }
        spoken.push(data.text);
        return new Response("test");
      };
      await nextClip(book, "placeholder", signal);
      const resumed = structuredClone(book);
      while (resumed.clips.length < resumed.passages.length) await nextClip(resumed, "placeholder", signal);
      assert.equal(requests, book.stage ? 1 : 0, JSON.stringify(resumed.parts));
      assert.equal(remembered, book.stage ? 1 : 0);
      assert.equal(resumed.passages[0].source, '"Hello!"');
      assert.deepEqual(
        spoken,
        mode === "stage"
          ? ["Hello there!", "Goodbye for now."]
          : mode === "wrong actor"
            ? ["Hello there!", "Goodbye!"]
            : ["Hello!", "Goodbye!"],
      );
    }
  } finally {
    globalThis.fetch = original;
    if (audio) globalThis.Audio = audio;
    else delete globalThis.Audio;
  }
});

test("pause, reload and writer retry reuse saved casting and planning without storing credentials", async () => {
  const original = globalThis.fetch;
  const calls = [];
  const key = "offline-only-marker";
  const signal = new AbortController().signal;
  let book = await extractStory(new File(['"Hello!" said Mira. "Goodbye!" said Hale.'], "test.txt"), "en", signal);
  book.stage = true;
  try {
    globalThis.fetch = async (_, options) => {
      const data = JSON.parse(options.body);
      if (data.lines) {
        calls.push("cast");
        return Response.json({
          cast: ["Mira", "Hale"].map((name) => ({ name, aliases: [] })),
          lines: data.lines.map((text, i) => ({
            text,
            speaker: data.dialogue.includes(i) ? (i ? "Hale" : "Mira") : "Narrator",
            reading: "natural",
          })),
        });
      }
      if (data.remember) {
        calls.push("plan");
        return Response.json({ notes: [], plan: [] });
      }
      assert.ok(data.turns);
      calls.push("writer");
      return calls.length === 3 ? new Response("", { status: 502 }) : Response.json({ script: data.turns });
    };
    for (let i = 1; i <= 2; i++) {
      await prepareStep(book, key, signal);
      assert.equal(calls.length, i);
      assert.equal(book.parts.length, 0);
      assert.ok(book.preparation);
      assert.ok(!JSON.stringify(book).includes(key));
      book = structuredClone(book);
    }
    await assert.rejects(prepareStep(book, key, signal));
    book = structuredClone(book);
    await prepareStep(book, key, signal);
    assert.equal(book.preparation, undefined);
    assert.ok(book.parts.length);
    await prepareStep(structuredClone(book), key, signal);
    assert.deepEqual(calls, ["cast", "plan", "writer", "writer"]);
  } finally {
    globalThis.fetch = original;
  }
});

test("a shared line saves its first recording before requesting the other voice", async () => {
  const original = globalThis.fetch,
    audio = globalThis.Audio;
  const signal = new AbortController().signal;
  const book = await extractStory(new File(['"Hello!"'], "test.txt"), "en", signal);
  book.parts = [{ speaker: "Mira", partner: "Hale", text: "Hello!" }];
  const voices = [];
  try {
    globalThis.Audio = class {
      duration = 1;
      set src(value) {
        if (value) queueMicrotask(() => this.onloadedmetadata());
      }
    };
    globalThis.fetch = async (_, options) => {
      voices.push(JSON.parse(options.body).voice);
      return new Response("mock");
    };
    await nextStep(book, "offline", signal);
    assert.equal(voices.length, 1);
    assert.ok(book.parts[0].partnerClip);
    assert.equal(book.clips.length, 0);
    const resumed = structuredClone(book);
    await nextStep(resumed, "offline", signal);
    assert.equal(resumed.clips.length, 1);
    assert.equal(voices.length, 2);
    assert.notEqual(voices[0], voices[1]);
  } finally {
    globalThis.fetch = original;
    if (audio) globalThis.Audio = audio;
    else delete globalThis.Audio;
  }
});

test("paragraphs stay apart, and a contents page is never read aloud", () => {
  const text = [
    "THE LAMP",
    "",
    "Contents",
    "",
    "   The Shop",
    "   “Run! Run!”",
    "",
    "",
    "The Shop",
    "",
    "Mira wiped",
    "the _old_ lamp.",
    "",
    "“Who is there?” she said. “Come in.”",
    "",
    "“Only me,” said Kabir.",
    "",
    "“It is a long story.",
    "",
    "“It began here.” He sat.",
    "",
    "“Run! Run!”",
    "",
    "Nobody ran.",
  ].join("\n");
  assert.deepEqual(
    splitPage(text, 1).map((p) => (p.heading ? "# " : p.opens ? "" : "+ ") + p.source),
    [
      "# THE LAMP",
      "# The Shop",
      "Mira wiped the old lamp.",
      "“Who is there?”",
      "+ she said.",
      "+ “Come in.”",
      "“Only me,”",
      "+ said Kabir.",
      "“It is a long story. “It began here.”",
      "+ He sat.",
      "# “Run! Run!”",
      "Nobody ran.",
    ],
  );
  assert.ok(splitPage("A first line\nand a second line.", 2).every((p) => !p.opens));
});

test("a poem under a title is marked, and the author's name belongs to the title", () => {
  const text = [
    "THE LAMP",
    "",
    "By Asha Rao",
    "",
    "   Now the lamps are lit,",
    "      And the boats are in.",
    "   Sleep, little one,",
    "",
    "Mira walked home along the river and thought about the lamp all the way.",
    "She was late.",
  ].join("\n");
  assert.deepEqual(
    splitPage(text, 1).map((p) => [p.heading ? "title" : p.verse ? "verse" : "", p.source.slice(0, 12)]),
    [
      ["title", "THE LAMP"],
      ["title", "By Asha Rao"],
      ["verse", "Now the lamp"],
      ["", "Mira walked "],
    ],
  );
});
