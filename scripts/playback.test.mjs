import test from "node:test";
import assert from "node:assert/strict";
import { shorten, remainingBeat, rhythm, ClipBuffer } from "../lib/playback.ts";

test("remove silence without changing speech, quiet consonants or the source recording", () => {
  const raw = new Float32Array(1000);
  raw.fill(.003,100,250);
  raw.fill(-.3,750,900);
  const original = raw.slice();
  const quick = shorten(raw,1000,"quick");
  const hold = shorten(raw,1000,"hold");
  assert.equal(quick.lead,25);
  assert.equal(quick.tail,25);
  assert.equal(hold.pcm.length,850);
  assert.ok(quick.pcm.length < shorten(raw,1000,"normal").pcm.length);
  assert.deepEqual(quick.pcm.filter(x=>x!==0),raw.filter(x=>x!==0));
  assert.deepEqual(raw,original);
  assert.equal(rhythm({text:"Wait…",reading:"urgent"}),"hold");
  assert.equal(shorten(new Float32Array(1000),1000,"quick"),undefined);
});

test("a duet waits for the last voice and counts silence before the first reply", () => {
  const pair = [{duration:900,tail:50},{duration:950,tail:25}];
  assert.equal(remainingBeat(65,pair,[{lead:25},{lead:40}]),15);
  assert.equal(remainingBeat(0,pair,[{lead:25}]),0);
  assert.equal(remainingBeat(700,pair,[{lead:25}]),650);
});

test("without a browser decoder the player reuses the original blob", async () => {
  const buffer = new ClipBuffer();
  const original = new Blob(["saved"]);
  const pending = buffer.get(original,"normal");
  assert.equal(buffer.get(original,"normal"),pending);
  assert.equal((await pending).blob,original);
});
