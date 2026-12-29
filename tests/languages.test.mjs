import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { heardAtHome, languages, writtenIn } from "../lib/languages.ts";
import { readDrama } from "../lib/play/drama.ts";
import { assignVoice, identity, initialCast, restoreCast } from "../lib/voices/casting.ts";

const tag = (code) => (code === "od" ? "or" : code);

test("ten Indian languages and English, each with its own line and voice on the home page", () => {
  assert.equal(languages.length, 11);
  for (const { code } of languages) {
    const line = heardAtHome[code];
    assert.ok(line && writtenIn(code, line), code + ": " + line);
    if (code !== "en") assert.doesNotMatch(line, /[a-z]/i);
    assert.ok(existsSync(new URL(`../public/audio/languages/${code}.mp3`, import.meta.url)), code + " has no voice");
  }
  // Nobody pasted one language into another.
  assert.equal(new Set(Object.values(heardAtHome)).size, 11);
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
    const say = heardAtHome[code];
    const script = `Nora | woman | child | scared\nHale | man | adult | loving\n\nNora | ${say}\nHale | ${say} ${say}\nNora | ${say}`;
    const play = readDrama(script, scene, known, code);
    assert.deepEqual(
      play?.lines.map((l) => l.speaker),
      ["Nora", "Hale", "Nora"],
      code,
    );
  }
});
