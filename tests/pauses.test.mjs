import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { addPauses, placePauses } from "../lib/voices/pauses.ts";

const rate = 24000;
/** A pretend voice: a tone for each letter, and silence of the given lengths between the pieces. */
function voice(pieces, waits) {
  const out = [];
  pieces.forEach((piece, i) => {
    const letters = piece.match(/\p{L}|\p{M}/gu).length;
    for (let s = 0; s < letters * 0.07 * rate; s++) out.push(0.3 * Math.sin(s / 20));
    for (let s = 0; s < (waits[i] ?? 0) * rate; s++) out.push(0);
  });
  return new Float32Array(out);
}
const seconds = (sound) => sound.length / rate;

test("a full stop gets a real pause, a comma a small one, and a stop in the voice without a mark stays", () => {
  const pieces = ["Shere Khan.", "That lame tiger,", "he has no right", "to hunt here."];
  const sound = voice(pieces, [0.2, 0.2, 0.2]);
  const text = pieces.join(" ");
  assert.deepEqual(
    placePauses(text, sound, rate).map((p) => p.mark),
    [0, 1],
  );
  assert.ok(Math.abs(seconds(addPauses(text, sound, rate)) - seconds(sound) - 0.4 - 0.1) < 0.05);
});

test("Hindi and Telugu full stops count too", () => {
  for (const pieces of [
    ["तुम कहाँ थे।", "मैं यहीं था।"],
    ["నువ్వు ఎక్కడ ఉన్నావు.", "నేను ఇక్కడే ఉన్నాను."],
  ]) {
    const sound = voice(pieces, [0.2]);
    assert.ok(seconds(addPauses(pieces.join(" "), sound, rate)) - seconds(sound) > 0.35);
  }
});

test("nothing is cut, and a line without marks or gaps stays the same", () => {
  const long = voice(["Go away.", "Now."], [1.2]);
  assert.equal(addPauses("Go away. Now.", long, rate).length, long.length, "an actor's long pause stays");
  const single = voice(["Go away from here"], []);
  assert.deepEqual(addPauses("Go away from here", single, rate), single);
  const joined = voice(["Go away. Now."], []);
  assert.deepEqual(addPauses("Go away. Now.", joined, rate), joined, "never a pause inside a word");
  assert.equal(addPauses("", new Float32Array(0), rate).length, 0);
  assert.equal(addPauses("Go. Now.", new Float32Array(rate), rate).length, rate);
});

test("a very long speech is quick to prepare", () => {
  const pieces = Array.from({ length: 60 }, () => "We have to go to the river now.");
  const sound = voice(
    pieces,
    pieces.map(() => 0.2),
  );
  const start = performance.now();
  assert.equal(placePauses(pieces.join(" "), sound, rate).length, 59);
  assert.ok(performance.now() - start < 1500);
});

test("the free Jungle Book is complete: every line has its recording, and its music is on our list", () => {
  const folder = new URL("../public/audio/the-jungle-book/", import.meta.url);
  const book = JSON.parse(readFileSync(new URL("book.json", folder)));
  const files = readdirSync(folder).filter((name) => name.endsWith(".mp3"));
  assert.equal(files.length, book.parts.length);
  assert.equal(book.passages.length, book.parts.length);
  assert.equal(book.durations.length, book.parts.length);
  const known = new Set(
    JSON.parse(readFileSync(new URL("../lib/play/music-list.json", import.meta.url))).map((p) => p.file),
  );
  const music = book.parts.flatMap((p) => p.music ?? []);
  assert.ok(music.length && music.every((m) => known.has(m.file)));
  assert.ok(book.parts.every((p) => book.names.includes(p.speaker)));
});
