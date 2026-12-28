import test from "node:test";
import assert from "node:assert/strict";
import { inRoom, even, level, shorten, remainingBeat, rhythm, ClipBuffer } from "../lib/voices/playback.ts";

test("remove silence without changing speech, quiet consonants or the source recording", () => {
  const raw = new Float32Array(1000);
  raw.fill(0.003, 100, 250);
  raw.fill(-0.3, 750, 900);
  const original = raw.slice();
  const quick = shorten(raw, 1000, "quick");
  const hold = shorten(raw, 1000, "hold");
  assert.equal(quick.lead, 25);
  assert.equal(quick.tail, 25);
  assert.equal(hold.pcm.length, 850);
  assert.ok(quick.pcm.length < shorten(raw, 1000, "normal").pcm.length);
  assert.deepEqual(
    quick.pcm.filter((x) => x !== 0),
    raw.filter((x) => x !== 0),
  );
  assert.deepEqual(raw, original);
  assert.equal(rhythm({ text: "Wait…", reading: "urgent" }), "hold");
  assert.equal(shorten(new Float32Array(1000), 1000, "quick"), undefined);
});

test("a duet waits for the last voice and counts silence before the first reply", () => {
  const pair = [
    { duration: 900, tail: 50 },
    { duration: 950, tail: 25 },
  ];
  assert.equal(remainingBeat(65, pair, [{ lead: 25 }, { lead: 40 }]), 15);
  assert.equal(remainingBeat(0, pair, [{ lead: 25 }]), 0);
  assert.equal(remainingBeat(700, pair, [{ lead: 25 }]), 650);
});

test("without a browser decoder the player reuses the original blob", async () => {
  const buffer = new ClipBuffer();
  const original = new Blob(["saved"]);
  const pending = buffer.get(original, "normal");
  assert.equal(buffer.get(original, "normal"), pending);
  assert.equal((await pending).blob, original);
});

test("every voice ends up equally strong, but a whisper stays softer and nothing clips", () => {
  const voice = (size) =>
    Float32Array.from({ length: 24000 }, (_, i) => (i % 12000 < 9000 ? Math.sin(i / 7) * size : 0));
  const strength = (s) => Math.sqrt(s.filter((v, i) => i % 12000 < 9000).reduce((a, v) => a + v * v, 0) / 18000);
  const [soft, loud, whisper] = [voice(0.05), voice(0.9), voice(0.5)];
  even(soft, 24000);
  even(loud, 24000);
  even(whisper, 24000, level({ reading: "hushed" }));
  assert.ok(Math.abs(strength(soft) - strength(loud)) < 0.01);
  assert.ok(strength(whisper) < strength(loud) * 0.85);
  for (const s of [soft, loud, whisper]) assert.ok(s.every((v) => Math.abs(v) <= 0.96));
  const silent = new Float32Array(4800);
  even(silent, 24000);
  assert.ok(silent.every((v) => v === 0));
});

test("a line rings softly in the room instead of stopping dead, and the words stay as they were", () => {
  const line = Float32Array.from({ length: 24000 }, (_, i) => Math.sin(i / 7) * 0.4);
  const out = inRoom(line, 24000);
  assert.equal(out.length, 24000 + 5280);
  const strength = (a, b) => Math.sqrt(out.slice(a, b).reduce((sum, v) => sum + v * v, 0) / (b - a));
  assert.ok(strength(24200, 25400) > 0.0005, "it rings");
  assert.ok(strength(24200, 25400) < strength(2000, 20000) / 8, "but only faintly");
  assert.ok(Math.abs(out[0]) < 0.001 && Math.abs(out.at(-1)) < 0.001, "no clicks");
  assert.ok(Math.abs(strength(2000, 20000) - 0.283) < 0.04, "the voice itself is not changed much");
  assert.deepEqual(inRoom(line, 24000), out);
});
