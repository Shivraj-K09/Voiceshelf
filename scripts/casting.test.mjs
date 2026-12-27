// node --experimental-strip-types --test scripts/casting.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { assignVoice, initialCast, restoreCast, supportedVoices, voiceReview, voiceLabel, rankedVoices } from "../lib/casting.ts";

const actor = voice => voice.split("_")[0];

for (const language of ["en", "hi", "te"]) {
  test(language + ": reserve the narrator and persist individual actors across sessions", () => {
    const cast = initialCast(language);
    const narrator = actor(cast[0].voice);
    const capacity = new Set([...supportedVoices].map(actor)).size;
    assert.ok(capacity >= 21);
    for (let i = 1; i < capacity; i++) {
      assignVoice(cast, language, "Guest " + i, "female");
    }
    assert.equal(new Set(cast.map(entry => actor(entry.voice))).size, capacity);
    const reopened = structuredClone(cast);
    for (const { speaker, voice } of cast) {
      assert.equal(assignVoice(reopened, language, speaker, "male"), voice);
    }
    const extra = assignVoice(reopened, language, "New guest", "unknown", [{ speaker: "Guest 1" }]);
    assert.notEqual(actor(extra), narrator);
    assert.notEqual(actor(extra), actor(cast[1].voice));
  });
}

test("older books retain recorded actors and leave unheard names available for fresh casting", () => {
  const cast = restoreCast("en", ["Narrator", "Anna", "Sam", "Pat", "Jo"], [{ speaker: "Anna" }]);
  assert.equal(assignVoice(cast, "en", "Anna"), "nupur_en_kids");
  assert.notEqual(actor(assignVoice(cast, "en", "Jo")), "nupur");
});

test("age and personality affect casting, and later clues do not silently recast", () => {
  const cast = initialCast("en");
  const pick = (speaker, gender, age, tone) => assignVoice(cast, "en", speaker, gender, [], { age, tone });
  assert.equal(pick("Mia", "female", "child", "playful"), "nupur_en_kids");
  assert.equal(pick("Ben", "male", "older", "gentle"), "rustom_en_suspense");
  assert.equal(pick("Lee", "male", "older", "intense"), "varun_en_suspense");
  const jay = pick("Jay", "male", "child", "playful");
  const [age, tone] = voiceReview(jay, "en");
  assert.ok(["child", "teen"].includes(age), "choose a youthful performance");
  assert.equal(tone, "playful");
  assert.equal(new Set(cast.map(a => actor(a.voice))).size, cast.length);
  assert.equal(pick("Jay", "male", "adult", "calm"), jay);
  assert.equal(pick("Mia", "female", "adult", "bold"), "nupur_en_kids");
});

test("every supported voice style has an individual listening review", () => {
  for (const voice of supportedVoices) {
    for (const language of ["en", "hi", "te"]) {
      const review = voiceReview(voice, language);
      assert.ok(review, voice + " " + language);
      assert.ok(review.every(Boolean), voice);
      assert.ok(voiceLabel(voice, language).includes(review[2]));
    }
  }
});

test("newly reviewed performances match the role and respect occupied actors", () => {
  const profile = { age: "older", tone: "bold", voiceHint: "female" };
  assert.equal(rankedVoices("hi", profile, new Set())[0], "shreya_hi_conversational");
  const available = rankedVoices("hi", profile, new Set(["shreya", "roopa"]));
  assert.ok(available.every(id => !/^(shreya|roopa)_/.test(id)));
  const neutral = rankedVoices("en", { age: "adult", tone: "neutral", voiceHint: "female" }, new Set());
  assert.equal(neutral[0], "zarina_en_conversation");
});

test("the same actor can suit different roles in different languages", () => {
  const voice = "pooja_te_conversation";
  assert.deepEqual(voiceReview(voice, "hi").slice(0, 2), ["teen", "neutral"]);
  assert.deepEqual(voiceReview(voice, "te").slice(0, 2), ["adult", "calm"]);
  const role = { voiceHint: "female", age: "adult", tone: "calm" };
  assert.equal(rankedVoices("te", role, new Set())[0], voice);
  assert.notEqual(rankedVoices("hi", role, new Set())[0], voice);
});
