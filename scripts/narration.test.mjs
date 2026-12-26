// bun test scripts/narration.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { splitPage } from "../lib/narration.ts";
import { beat, delivery, direct, resolveScene, sceneRequest, shelfAt, vote } from "../lib/scene.ts";

const split = text => splitPage(text, 1).map(p => (p.dialogue ? "* " : "") + p.source);

test("apostrophes do not end speech in single quotes", () => {
  assert.deepEqual(split("‘Don’t go,’ said Mira. ‘It’s late.’"), ["* ‘Don’t go,’", "said Mira.", "* ‘It’s late.’"]);
  assert.deepEqual(split("'Don't go,' said Mira. 'It's late.'"), ["* 'Don't go,'", "said Mira.", "* 'It's late.'"]);
  assert.deepEqual(split("‘The boys’ hats are gone,’ said Tom."), ["* ‘The boys’ hats are gone,’", "said Tom."]);
  assert.deepEqual(split("‘Get ’em!’ he cried."), ["* ‘Get ’em!’", "he cried."]);
  assert.deepEqual(split("'Get 'em!' he cried."), ["* 'Get 'em!'", "he cried."]);
  assert.deepEqual(split("‘She said “no,” and left,’ said Tom."), ["* ‘She said “no,” and left,’", "said Tom."]);
});

test("narration keeps its apostrophes and double quotes split as before", () => {
  assert.deepEqual(split("'Twas late. The dogs' bowls were empty. He said, 'Go.'"), ["'Twas late. The dogs' bowls were empty. He said,", "* 'Go.'"]);
  assert.deepEqual(split("Mira’s coat wasn’t dry."), ["Mira’s coat wasn’t dry."]);
  assert.deepEqual(split("“He said ‘go,’ so I’m off,” said Mira."), ["* “He said ‘go,’ so I’m off,”", "said Mira."]);
  assert.deepEqual(split('"Don\'t!" said Hale. Then he left.'), ['* "Don\'t!"', "said Hale. Then he left."]);
});

test("speech tags work the same in single and double quotes", () => {
  const speakers = text => {
    const passages = splitPage(text, 1);
    const request = sceneRequest(passages, [], []);
    const { output } = resolveScene(request, { cast: [], lines: request.lines.map(text => ({ text, speaker: "" })) }, []);
    assert.deepEqual(output.map(p => p.text), passages.map(p => p.source));
    return output.map(p => p.speaker);
  };
  const double = "“Don’t go,” said Mira, “not yet.” “Why?” asked Hale.";
  const single = double.replace(/“/g, "‘").replace(/”/g, "’");
  assert.deepEqual(speakers(single), ["Mira", "Narrator", "Mira", "Hale", "Narrator"]);
  assert.deepEqual(speakers(single), speakers(double));
});

const shelf = (speakers, headings = {}) => {
  const names = ["Narrator", ...new Set(speakers.filter(name => name !== "Narrator"))];
  const parts = speakers.map(speaker => ({ speaker }));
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
  const parts = [{speaker:"Mira", partner:"Hale"}, ...Array(30).fill({speaker:"Narrator"}),
    ...Array(30).fill({speaker:"Mira", say:""}), {speaker:"Hale"}];
  const passages = parts.map(() => ({source:"The rain kept falling."}));
  assert.deepEqual(shelfAt(names, parts, passages, parts.length - 1), ["Mira", "Hale"]);
  passages[30].heading = true;
  assert.deepEqual(shelfAt(names, parts, passages, parts.length - 1), ["Hale"]);
});

test("people keep their order, leave after a long silence and at a new chapter", () => {
  const quiet = shelf(["Mira", "Hale", ...Array(30).fill("Hale"), "Mira"]);
  assert.equal(quiet[23], "Mira,Hale");
  assert.equal(quiet[24], "Hale");
  assert.equal(quiet.at(-1), "Mira,Hale");
  assert.deepEqual(shelf(["Mira", "Narrator", "Narrator", "Hale"], { 1: "Chapter 2" }), ["Mira", "Narrator", "Narrator", "Hale"]);
});

const play = (text, speakers) => {
  const passages = splitPage(text, 1);
  let k = 0;
  const parts = passages.map(p => ({ speaker: p.dialogue ? speakers[k++] : "Narrator", text: p.source }));
  return { parts, passages, read: direct(parts, passages).filter(p => p.speaker === "Narrator").map(p => p.say ?? p.text) };
};

test("the narrator skips speech tags and small gestures, but introduces each voice once", () => {
  const { read } = play("“Hi,” said Mira. “Hello,” said Hale. “Cold night.” Mira nodded. “Very,” she said quietly, “too cold.” “Go in,” said Hale. The door slammed.",
    ["Mira", "Hale", "Hale", "Mira", "Mira", "Hale"]);
  assert.deepEqual(read, ["said Mira.", "said Hale.", "", "", "The door slammed."]);
});

test("the narrator keeps news, answers and lines it had to read itself", () => {
  const talk = "“One,” said Mira. “Two,” said Hale. ";
  const kept = (text, speakers) => play(talk + text, ["Mira", "Hale", ...speakers]).read.slice(2);
  assert.deepEqual(kept("“Anyone?” Nobody answered. “Fine.”", ["Mira", "Mira"]), ["Nobody answered."]);
  assert.deepEqual(kept("“Coming?” Hale nodded. “Good.”", ["Mira", "Mira"]), ["Hale nodded."]);
  assert.deepEqual(kept("“Ready?” Hale replied that he was not. “Oh.”", ["Mira", "Mira"]), ["Hale replied that he was not."]);
  assert.deepEqual(kept("“Who?” said Hale.", ["Narrator"]).at(-1), "said Hale.");
});

test("audio that already exists is skipped whole or left alone", () => {
  const { parts, passages } = play("“Hi,” said Mira. “Yes,” said Mira. The lamp died. “Oh!” cried Mira.", ["Mira", "Mira", "Mira"]);
  assert.deepEqual(direct(parts, passages).map(p => p.say), [undefined, undefined, undefined, "The lamp died.", undefined, ""]);
  assert.deepEqual(direct(parts, passages, 6).map(p => p.say), [undefined, undefined, undefined, undefined, undefined, ""]);
});

test("three answers settle on the speaker most agree on", () => {
  const answers = ["Joseph", "Kabir", "Joseph Pinto"].map(name => ({ cast: [], speakers: { 1: name } }));
  assert.equal(vote(answers, [1]).speakers[1], "Joseph Pinto");
  assert.equal(vote([{ cast: [], speakers: {} }, answers[1]], [1]).speakers[1], "Kabir");
});

test("a couple with one surname stays two people, and reported speech is not a tag", () => {
  const passages = splitPage("Mr. Bennet and Mrs. Bennet were home. “It is let,” said Mrs. Bennet. Mr. Bennet replied that he had not heard. “But it is,” returned she; “at last.” “Who has it?” said Mr. Bennet.", 1);
  const request = sceneRequest(passages, [], []);
  const person = (name, voiceHint) => ({ name, aliases: [], voiceHint });
  const lines = request.lines.map((text, i) => ({ text, speaker: passages[i].dialogue ? "Mr. Bennet" : "" }));
  const { output } = resolveScene(request, { cast: [person("Mr. Bennet", "male"), person("Mrs. Bennet", "female")], lines }, []);
  assert.deepEqual(output.filter((_, i) => passages[i].dialogue).map(p => p.speaker), ["Mrs. Bennet", "Mrs. Bennet", "Mrs. Bennet", "Mr. Bennet"]);
});

test("titles stand alone and long prose is cut after a sentence", () => {
  assert.deepEqual(splitPage("The Lost\nThursday", 1).map(p => [p.source, p.heading]), [["The Lost Thursday", true]]);
  const story = "Leela waited by the door for Mr. Pinto. ".repeat(9).trim();
  const [title, ...prose] = splitPage(`2. The voice in the cupboard\n${story}`, 3);
  assert.deepEqual([title.source, title.heading], ["2. The voice in the cupboard", true]);
  assert.ok(prose.length > 1 && prose.every(p => p.source.endsWith("Pinto.") && !p.heading));
  assert.equal(splitPage("He left in\n1912. She stayed.", 2).some(p => p.heading), false);
});

test("a sentence split by its tag is spoken in one breath", () => {
  const { parts, passages } = play("“Hi,” said Mira. “Don’t go,” said Mira, “not yet.” “Fine.”", ["Mira", "Mira", "Mira", "Hale"]);
  assert.deepEqual(direct(parts, passages).map(p => p.say), [undefined, undefined, "“Don’t go, not yet.”", "", "", undefined]);
});

test("a new sentence after the tag keeps its full stop", () => {
  const { parts, passages } = play("“Hi,” said Mira. “One more,” said Mira. “Dad likes it.”", ["Mira", "Mira", "Mira"]);
  assert.equal(direct(parts, passages)[2].say, "“One more. Dad likes it.”");
});

test("voices act the tags, and pauses follow the scene", () => {
  const { parts, passages } = play("“Shh,” she whispered. “What?” he shouted. “Nothing.” The clock stopped. “Wait—” “No.”", ["Mira", "Hale", "Mira", "Mira", "Hale"]);
  const loud = i => delivery(parts, passages, i).loudness;
  assert.ok(loud(0) < 1 && loud(2) > 1 && loud(4) === 1 && loud(5) === 1);
  assert.equal(beat(parts, passages, 6, 7), 0);
  assert.ok(beat(parts, passages, 4, 5) > beat(parts, passages, 2, 4));
  assert.ok(beat(parts, [{ source: "End." }, { source: "2. Next", heading: true }], 0, 1) > 1000);
});
