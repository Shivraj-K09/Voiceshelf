import assert from "node:assert/strict";
import test from "node:test";
import { findPieces, isPiece, readPlan, share, tooMuch, trimPlan } from "../lib/play/music.ts";
import { musicAt } from "../components/player/use-music.ts";
import { POST } from "../app/api/narrate/route.ts";
import { GET } from "../app/api/music/[file]/route.ts";

const lines = Array.from({ length: 12 }, (_, i) => ({
  speaker: i % 2 ? "Omar" : "Lila",
  say: "We have to talk about the boat now. ".repeat(3),
}));
const plan = (...rows) => ["PLACE | India, long ago, a river", ...rows].join("\n");

test("a plan is read in order, and nonsense is left out", () => {
  const { place, rows } = readPlan(
    plan(
      "9 | 10 | Suspenseful, Dark | coming | low strings | dread",
      "1 | 2 | Calming | now | flute | evening",
      "5 | 90 | Dark | now | x | y",
      "a | b",
      "4 | 3 | Dark | now | x | y",
      "6 | 7 | Purple | now | x | y",
    ),
    lines,
  );
  assert.equal(place, "India, long ago, a river");
  assert.deepEqual(
    rows.map((r) => [r.from, r.to, r.feels[0], r.coming]),
    [
      [0, 1, "Calming", false],
      [8, 9, "Suspenseful", true],
    ],
  );
});

test("music never takes over: too much is seen, and what is left always has silence around it", () => {
  const read = (...rows) => readPlan(plan(...rows), lines).rows;
  assert.ok(tooMuch(lines, read("1 | 12 | Dark | now | strings | x")));
  assert.ok(
    tooMuch(lines, read("1 | 2 | Dark | now | strings | x", "3 | 4 | Dark | now | strings | x")),
    "no silence between them",
  );
  assert.ok(!tooMuch(lines, read("1 | 2 | Calming | coming | flute | x", "8 | 9 | Dark | coming | strings | x")));
  for (const rows of [
    read("1 | 12 | Dark | now | s | x"),
    read("1 | 4 | Dark | now | s | x", "5 | 8 | Dark | now | s | x", "10 | 12 | Dark | now | s | x"),
  ]) {
    const kept = trimPlan(lines, rows);
    assert.ok(kept.length && share(lines, kept) <= 0.6, String(share(lines, kept)));
    assert.ok(kept.every((row, i) => !i || row.from > kept[i - 1].to + 1));
  }
  const short = [{ speaker: "Omar", say: "No." }, ...lines];
  assert.deepEqual(
    trimPlan(short, readPlan(plan("1 | 1 | Dark | now | s | x"), short).rows),
    [],
    "a moment of one second",
  );
});

test("pieces fit the feeling, bad news stays slow, and a book never hears the same piece twice", () => {
  const [row] = readPlan(plan("8 | 9 | Suspenseful, Dark | coming | violins, basses | bad news"), lines).rows;
  const found = findPieces(row, new Set());
  assert.equal(found.length, 14);
  assert.ok(found.slice(0, 5).every((p) => p.feel.includes("Suspenseful") && p.bpm <= 85));
  const again = findPieces(row, new Set(found.map((p) => p.title)));
  assert.ok(again.every((p) => !found.includes(p)));
});

test("a line knows its music, also after a jump", () => {
  const parts = Array.from({ length: 10 }, (_, i) =>
    i === 2 ? { music: { file: "a.mp3", title: "A", lines: 3 } } : {},
  );
  assert.deepEqual(
    [1, 2, 4, 5, 9].map((i) => musicAt(parts, i)?.start),
    [undefined, 2, 2, undefined, undefined],
  );
});

test("the route plans, asks again when there is too much, and picks real pieces", async () => {
  const old = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (_, options) => {
    const { messages } = JSON.parse(options.body);
    asked.push(messages[1].content);
    const planning = messages[0].content.startsWith("You choose the music");
    const content = !planning
      ? "2"
      : asked.length === 1
        ? plan("1 | 12 | Dark | now | strings | x")
        : plan("1 | 2 | Calming | coming | flute | x", "8 | 9 | Dark | coming | strings | x");
    return Response.json({
      id: "x",
      object: "chat.completion",
      created: 1,
      model: "x",
      choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }],
    });
  };
  try {
    const body = { key: "offline", language: "en", music: lines, scene: "The river was quiet.", used: [] };
    const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }));
    const { cues } = await response.json();
    assert.deepEqual(
      cues.map((c) => [c.from, c.to]),
      [
        [0, 1],
        [7, 8],
      ],
    );
    assert.ok(cues.every((c) => isPiece(c.file)) && cues[0].file !== cues[1].file);
    assert.equal(asked.length, 4);
    assert.match(asked[1], /too much music/);
  } finally {
    globalThis.fetch = old;
  }
});

test("only pieces from the list can be fetched through our site", async () => {
  const old = globalThis.fetch;
  let from = "";
  globalThis.fetch = async (url) => ((from = String(url)), new Response("music"));
  const get = (file) => GET(new Request("http://localhost"), { params: Promise.resolve({ file }) });
  try {
    for (const bad of ["../../secret", "https://example.com/x.mp3", "nothing.mp3"])
      assert.equal((await get(bad)).status, 404);
    assert.equal(from, "");
    const good = await get("Lost Frontier.mp3");
    assert.equal(good.headers.get("content-type"), "audio/mpeg");
    assert.match(from, /^https:\/\/incompetech\.com\/.*Lost%20Frontier\.mp3$/);
    globalThis.fetch = async () => new Response(null, { status: 500 });
    assert.equal((await get("Lost Frontier.mp3")).status, 502);
  } finally {
    globalThis.fetch = old;
  }
});

test("the planner's own way of writing is understood too", () => {
  const { place, rows } = readPlan(
    "India, Seeonee hills, a warm evening at a wolf cave\n\nfrom line 7 | to line 10 | Suspenseful, Dark | coming | low bowed strings | quiet dread",
    lines,
  );
  assert.match(place, /^India, Seeonee hills/);
  assert.deepEqual(
    rows.map((r) => [r.from, r.to, r.coming]),
    [[6, 9, true]],
  );
});
