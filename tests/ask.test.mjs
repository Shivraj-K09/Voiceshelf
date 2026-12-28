import assert from "node:assert/strict";
import test from "node:test";
import { recent, spoils, supported } from "../lib/play/ask.ts";
import { untold } from "../lib/languages.ts";
import { POST } from "../app/api/narrate/route.ts";

const heard = [
  { speaker: "Tabaqui", text: "The tiger has changed his hunting ground, Mother Wolf. He hunts in these hills now." },
  { speaker: "Father Wolf", text: "Shere Khan. That lame tiger. He has no right to hunt here." },
];

test("an answer needs a line the listener really heard", () => {
  assert.ok(supported("That lame tiger. He has no right to hunt here", heard));
  assert.ok(supported("Father Wolf: Shere Khan. That lame tiger.", heard));
  assert.ok(supported("the tiger has changed his hunting ground, mother wolf", heard));
  assert.ok(!supported("Mowgli kills Shere Khan with the buffaloes", heard));
  assert.ok(!supported("", heard));
  assert.ok(!supported("tiger", heard), "one word proves nothing");
  assert.ok(supported("आख़िरी ट्रेन जा चुकी है", [{ speaker: "नोरा", text: "आपने तो कहा था कि आख़िरी ट्रेन जा चुकी है।" }]));
});

test("a name from later in the book gives something away, unless the listener said it", () => {
  assert.ok(spoils("He is a baby, and his name is Mowgli.", "Who is the baby?", ["Mowgli"]));
  assert.ok(!spoils("He is a baby they found.", "Who is the baby?", ["Mowgli"]));
  assert.ok(!spoils("We have not met Mowgli.", "Who is Mowgli?", ["Mowgli"]));
  assert.ok(!spoils("She was annoyed.", "Why?", ["Ann"]), "only whole names");
});

test("a very long book sends its newest lines", () => {
  const book = Array.from({ length: 5000 }, (_, i) => ({ speaker: "A", text: "line " + i }));
  const sent = recent(book);
  assert.ok(sent.length <= 1500 && sent.at(-1).text === "line 4999");
  assert.deepEqual(recent(heard), heard);
  assert.equal(recent([{ speaker: "A", text: "x".repeat(70_000) }, ...heard]).length, 2);
});

async function asking(body, answers) {
  const old = globalThis.fetch;
  const sent = [];
  globalThis.fetch = async (url, options) => {
    sent.push({ url: String(url), body: options.body });
    const next = answers.shift();
    if (typeof next === "number") return new Response("{}", { status: next });
    if (String(url).endsWith("/translate"))
      return Response.json({ request_id: "x", translated_text: next, source_language_code: "en-IN" });
    if (String(url).includes("speech-to-text")) return Response.json({ request_id: "x", transcript: next });
    const message = { role: "assistant", content: JSON.stringify(next) };
    return Response.json({
      id: "x",
      object: "chat.completion",
      created: 1,
      model: "x",
      choices: [{ index: 0, finish_reason: "stop", message }],
    });
  };
  try {
    const response = await POST(
      new Request("http://localhost/api", {
        method: "POST",
        body: JSON.stringify({ key: "offline", language: "en", ...body }),
      }),
    );
    return { status: response.status, sent, data: response.ok ? await response.json() : undefined };
  } finally {
    globalThis.fetch = old;
  }
}
const question = { question: "Who is Shere Khan?", heard, later: ["Mowgli"] };
const good = {
  proof: "Shere Khan. That lame tiger.",
  told: true,
  answer: "Shere Khan is a lame tiger who hunts in these hills now.",
};

test("the route answers from the heard lines, and only sends those", async () => {
  const { data, sent } = await asking(question, [good]);
  assert.equal(data.answer, good.answer);
  assert.equal(sent.length, 1);
  assert.equal(data.told, true);
  assert.ok(!sent[0].body.includes("Mowgli"), "the model never sees a name from later");
});

test("a spoiler or an invented proof is asked again, and never reaches the listener", async () => {
  const spoiler = { ...good, answer: "Shere Khan is a tiger, and Mowgli will kill him." };
  const invented = { ...good, proof: "He dies under the feet of the buffaloes" };
  assert.equal((await asking(question, [spoiler, good])).data.answer, good.answer);
  assert.equal((await asking(question, [spoiler, invented])).data.answer, untold.en);
});

test("a question about something later is not answered, in any language", async () => {
  const none = { proof: "", told: false, answer: "" };
  assert.equal((await asking({ ...question, question: "How does it end?" }, [none])).data.answer, untold.en);
  assert.equal((await asking({ ...question, language: "ta" }, [none])).data.answer, untold.ta);
  assert.equal(
    (await asking({ ...question, language: "hi" }, [good, good])).data.answer,
    untold.hi,
    "English for a Hindi listener",
  );
  const early = await asking({ ...question, heard: [] }, []);
  assert.equal(early.data.answer, untold.en);
  assert.equal(early.data.told, false, "so the player can offer the skipped part");
  assert.equal(early.sent.length, 0, "nothing is paid before the first line");
});

test("Saaras writes down a spoken question, and a bad key is reported", async () => {
  const recording = Buffer.from("sound").toString("base64");
  const { data, sent } = await asking({ recording, type: "audio/webm", names: ["Shere Khan"] }, [
    " Who is Shere Khan? ",
  ]);
  assert.equal(data.question, "Who is Shere Khan?");
  assert.match(sent[0].url, /speech-to-text$/);
  assert.equal((await asking({ recording, type: "text/html", names: [] }, [])).status, 400);
  assert.equal((await asking(question, [403])).status, 403);
});

test("a tapped line is translated from the language of the story, for the person who says it", async () => {
  const tapped = { line: "I am hungry.", from: "en", language: "hi", gender: "female" };
  const { data, sent } = await asking(tapped, ["मैं भूखी हूँ।"]);
  assert.equal(data.meaning, "मैं भूखी हूँ।");
  const body = JSON.parse(sent[0].body);
  assert.deepEqual(
    [body.input, body.source_language_code, body.target_language_code, body.speaker_gender],
    ["I am hungry.", "en-IN", "hi-IN", "Female"],
  );
  const other = await asking({ line: "मुझे भूख लगी है।", from: "en", language: "od" }, ["ମୋତେ ଭୋକ ଲାଗୁଛି।"]);
  const unknown = JSON.parse(other.sent[0].body);
  assert.deepEqual([unknown.source_language_code, unknown.target_language_code], ["hi-IN", "od-IN"]);
  assert.ok(!("speaker_gender" in unknown));
  // Already in the chosen language, so nothing is sent.
  const same = await asking({ line: "मुझे भूख लगी है।", from: "en", language: "hi" }, []);
  assert.deepEqual([same.data.meaning, same.sent.length], ["मुझे भूख लगी है।", 0]);
});

test("a translation that is empty or refused is an error, not an empty line", async () => {
  const tapped = { line: "I am hungry.", from: "en", language: "hi" };
  assert.equal((await asking(tapped, [" "])).status, 502);
  assert.equal((await asking(tapped, [403])).status, 403);
  assert.equal((await asking({ ...tapped, line: "x".repeat(1001) }, [])).status, 400);
});
