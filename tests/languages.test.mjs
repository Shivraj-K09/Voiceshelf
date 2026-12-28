import assert from "node:assert/strict";
import test from "node:test";
import { books } from "../lib/demo/demo-books.ts";
import { languages, writtenIn } from "../lib/languages.ts";
import { readDrama } from "../lib/play/drama.ts";
import { assignVoice, identity, initialCast, restoreCast } from "../lib/voices/casting.ts";

const tag = (code) => (code === "od" ? "or" : code);
const lines = (code) =>
  books["the-last-train"].scenes.map(({ lines: [line] }) => (code === "en" ? line.text : line.translations[code]));

test("ten Indian languages and English, each with the whole sample in its own script", () => {
  assert.equal(languages.length, 11);
  for (const { code } of languages) {
    assert.equal(lines(code).length, 9);
    for (const line of lines(code)) assert.ok(line && writtenIn(code, line), code + ": " + line);
    if (code !== "en") for (const line of lines(code)) assert.doesNotMatch(line, /[a-z]/i);
  }
  // Nobody pasted one language into another.
  assert.equal(new Set(languages.map(({ code }) => lines(code)[0])).size, 11);
});

test("six people in a play get six different voices that speak the language", () => {
  const people = [
    ["Father", "male", "loving", "adult"],
    ["Mother", "female", "loving", "adult"],
    ["Tiger", "male", "dangerous", "adult"],
    ["Girl", "female", "scared", "child"],
    ["Grandfather", "male", "wise", "older"],
    ["Friend", "female", "funny", "adult"],
  ];
  for (const { code } of languages) {
    const cast = initialCast(code);
    for (const [name, hint, kind, age] of people) assignVoice(cast, code, name, hint, [], { kind, age });
    assert.equal(new Set(cast.map((a) => identity(a.voice))).size, 7, code);
    for (const { voice, pitch } of cast.slice(1)) {
      assert.ok(!voice.includes("_") || voice.split("_")[1] === tag(code), code + " got " + voice);
      assert.equal(pitch, 0);
    }
  }
});

test("a book read word for word also keeps to voices of its language", () => {
  for (const { code } of languages.slice(3)) {
    const cast = initialCast(code);
    assignVoice(cast, code, "Girl", "female", [], { age: "child", years: 7 });
    assignVoice(cast, code, "Grandfather", "male", [], { age: "older", years: 75 });
    assert.ok(
      cast.every(({ voice }) => !voice.includes("_") || voice.split("_")[1] === tag(code)),
      code,
    );
    assert.equal(restoreCast(code, ["Narrator", "Girl"], [{ speaker: "Girl" }])[0].speaker, "Narrator");
  }
});

test("a play written in any of the languages is understood", () => {
  const known = ["Nora", "Hale"].map((name) => ({ name, aliases: [], voiceHint: "unknown" }));
  const scene = "Nora looked at the train and Hale looked at Nora. ".repeat(6);
  for (const { code } of languages) {
    const say = lines(code);
    const script = `Nora | woman | child | scared\nHale | man | adult | loving\n\nNora | ${say[3]} ${say[6]}\nHale | ${say[4]} ${say[7]}\nNora | ${say[5]}`;
    const play = readDrama(script, scene, known, code);
    assert.deepEqual(
      play?.lines.map((l) => l.speaker),
      ["Nora", "Hale", "Nora"],
      code,
    );
  }
});
