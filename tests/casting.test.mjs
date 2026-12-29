import assert from "node:assert/strict";
import test from "node:test";
import {
  assignVoice,
  identity,
  initialCast,
  isVoice,
  rankedVoices,
  restoreCast,
  styleVoices,
  voiceLabel,
  voicePitch,
  voices,
} from "../lib/voices/casting.ts";
import { languageCodes } from "../lib/languages.ts";

for (const language of languageCodes) {
  test(language + ": everyone gets their own actor, the narrator keeps theirs, and nobody changes later", () => {
    const cast = initialCast(language);
    for (let i = 1; i < voices.length; i++) assignVoice(cast, language, "Guest " + i, i % 2 ? "female" : "male");
    assert.equal(new Set(cast.map((entry) => entry.voice)).size, voices.length);
    const reopened = structuredClone(cast);
    for (const { speaker, voice } of cast) assert.equal(assignVoice(reopened, language, speaker, "male"), voice);
    // With more people than actors, the narrator and whoever just spoke are still left alone.
    const extra = assignVoice(reopened, language, "New guest", "unknown", [{ speaker: "Guest 1" }]);
    assert.ok(![cast[0].voice, cast[1].voice].includes(extra));
  });
}

test("Bulbul v3 has 37 voices, each listed once with a note", () => {
  assert.equal(new Set(voices).size, 37);
  for (const voice of voices) assert.match(voiceLabel(voice), /^[A-Z][a-z]+ - .+/);
});

test("age, gender and character choose the actor", () => {
  const best = (person) => rankedVoices("en", person, new Set(["ratan"]))[0];
  assert.equal(best({ voiceHint: "male", age: "teen", tone: "playful" }), "rohan");
  assert.equal(best({ voiceHint: "male", years: 45, tone: "intense" }), "varun");
  assert.notEqual(best({ voiceHint: "male", age: "older" }), "varun");
  // The first old man and old woman get the closest voices. The next ones get a measured actor.
  const both = (person) => rankedVoices("en", person, new Set(["ratan"])).slice(0, 2);
  assert.equal(both({ voiceHint: "male", years: 80 })[0], "mani_hi_conversational");
  const [old, next] = both({ voiceHint: "female", age: "older", tone: "calm" });
  assert.equal(old, "aparna_en_companion");
  assert.ok(["priya", "tanya", "roopa"].includes(next));
  assert.deepEqual(both({ voiceHint: "female", years: 7, tone: "playful" }), ["pooja", "shruti"]);
  assert.equal(rankedVoices("en", { years: 80, voiceHint: "male" }, new Set(["mani"]))[0].includes("_"), false);
  for (const tone of ["calm", "gentle", "bold", "neutral"]) {
    const first = rankedVoices("en", { voiceHint: "female", years: 70, tone }, new Set()).slice(0, 4);
    assert.ok(!first.includes("neha"), "she drifts between lines");
  }
});

test("the height of the voice fits the age, with only a small lift", () => {
  const measured = {
    pooja: 229,
    dev: 212,
    kavitha: 253,
    ishita: 211,
    shruti: 229,
    suhani: 202,
    rohan: 170,
    tarun: 183,
  };
  const height = (person) => {
    const voice = rankedVoices("en", person, new Set(["ratan", "nupur"]))[0];
    const pitch = voicePitch(voice, person);
    assert.ok(pitch >= -0.06 && pitch <= 0.26);
    return { voice, hertz: (measured[voice] ?? 0) * (1 + 1.4 * pitch) };
  };
  assert.ok(height({ years: 6, voiceHint: "female" }).hertz > 260);
  assert.ok(height({ years: 8, voiceHint: "male" }).hertz > 240, "a small boy never sounds like a man");
  const boy = height({ years: 15, voiceHint: "male" });
  assert.ok(boy.hertz > 145 && boy.hertz < 190, boy.voice);
});

test("old people take their time, and it is saved with their voice", () => {
  const cast = initialCast("en");
  assignVoice(cast, "en", "Dev", "male", [], { years: 80, age: "older" });
  assignVoice(cast, "en", "Tara", "female", [], { years: 8, age: "child" });
  assignVoice(cast, "en", "Leena", "female", [], { years: 40, age: "adult" });
  assert.deepEqual(
    cast.map((a) => a.tempo ?? 1),
    [1, 0.9, 1.03, 1],
  );
  assert.equal(cast[1].pitch, 0, "no change to the sound itself");
});

test("books from before Bulbul v3 keep their recorded voices and their own sound", () => {
  const cast = restoreCast("en", ["Narrator", "Anna", "Sam"], [{ speaker: "Anna" }]);
  assert.equal(assignVoice(cast, "en", "Anna"), "nupur_en_kids");
  assert.equal(voicePitch("nupur_en_kids", { age: "child" }), 0);
  assert.equal(voiceLabel("nupur_en_kids"), "Nupur - kids");
  assert.notEqual(identity(assignVoice(cast, "en", "Sam", "male")), "nupur");
});

test("a child in a play gets a light voice that is easy to hear for a long time, in every language", () => {
  for (const code of languageCodes)
    for (const voiceHint of ["female", "male"]) {
      const [voice] = styleVoices(code, { age: "child", years: 7, voiceHint, kind: "ordinary" }, initialCast(code));
      assert.ok(voice && !voice.includes("_kids"), code + " " + voice);
    }
  assert.equal(
    styleVoices("en", { age: "child", years: 7, voiceHint: "male" }, initialCast("en"))[0],
    "ishita_en_stories",
  );
});

test("only real voice names reach Sarvam", () => {
  for (const good of ["ratan", "ishita", "ratan_hi_latenight"]) assert.ok(isVoice(good));
  for (const bad of ["", "Ratan", "a b", "x".repeat(80), "../x", 4, null]) assert.ok(!isVoice(bad));
});

test("a tiger gets a deeper voice than a jackal, and both stay men", () => {
  const man = { voiceHint: "male", age: "adult", tone: "bold" };
  const [tiger] = rankedVoices("en", { ...man, depth: "very deep" }, new Set(["ratan"]));
  const [jackal] = rankedVoices("en", { ...man, depth: "light" }, new Set(["ratan"]));
  assert.ok(["varun", "aditya", "mani", "kabir", "mohit"].includes(tiger), tiger);
  assert.ok(!["varun", "aditya", "mani", "kabir", "mohit"].includes(jackal), jackal);
});
