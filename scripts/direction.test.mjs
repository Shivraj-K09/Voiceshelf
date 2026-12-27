import test from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/narrate/route.ts";
import { directStage, inflections, interpret, performance } from "../lib/direction.ts";
import { beat, delivery, direct } from "../lib/scene.ts";
import { rhythm } from "../lib/playback.ts";
import { extractStory, nextStep } from "../lib/narration.ts";

const N="Narrator";
const scene = (...lines) => lines.map(([speaker,text,reading="natural",say],from)=>({
  from,part:{speaker,text,reading,say},passage:{source:text,dialogue:speaker!==N,page:1}
}));
function run(rows,plan=[],start=0) {
  const before=structuredClone(rows);
  directStage(rows,plan,start);
  const parts=rows.map(r=>r.part), passages=rows.map(r=>r.passage);
  assert.deepEqual(rows.map(r=>[r.passage,r.part.speaker,r.part.text,r.part.say]),before.map(r=>[r.passage,r.part.speaker,r.part.text,r.part.say]));
  assert.deepEqual(direct(structuredClone(parts),passages,0),parts);
  return {parts,passages,moods:parts.map(p=>p.reading),pause:(a,b)=>beat(parts,passages,a,b),voice:i=>delivery(parts,passages,i)};
}
test("an alarm carries into narration, silence breaks the rush, then a reply lands",()=>{
  const {moods,voice,pause}=run(scene(["Ria","Run!"],[N,"The glass shattered."],["Ali","Where?"],[N,"No one spoke."],["Ria","Behind me."]));
  assert.deepEqual(moods,["urgent","tense","uncertain","hushed","hushed"]);
  assert.ok(voice(0).pace>voice(1).pace && voice(1).pace>voice(3).pace);
  assert.ok(voice(1).loudness<voice(0).loudness);
  assert.ok(pause(0,1)<pause(1,2) && pause(3,4)>500);
});

test("quiet warning beats the plan and a whisper does not spread forever",()=>{
  const {moods,voice}=run(scene(["A","Run!","hushed"],[N,"she whispered.","natural",""],["B","Where?"],["C","Here."]),
    [{from:0,pace:"quick",play:[{who:"A",action:"warn"}]}]);
  assert.deepEqual(moods,["hushed","natural","hushed","natural"]);
  assert.ok(voice(0).pace<1 && voice(0).loudness<1);
});

test("a turn in a split speech takes one pause, even across a hidden attribution",()=>{
  const rows=scene(["A","Look."],[N,"said A.","natural",""],[N,"The lid moved."],[N,"A key fell."]);
  rows[3].from=2;
  const {pause}=run(rows,[{from:40,turn:42,pace:"steady",play:[]}],40);
  assert.equal(pause(0,2),420);
  assert.ok(pause(2,3)<200);
});

test("the performed interruption, an echo and a joint line keep their places",()=>{
  const rows=scene(["A","I had time.","natural","I had—"],["B","Wait!"],["A","The lock."],["B","","uncertain","Lock?"],["A","Yes."] );
  rows[4].part.partner="C";
  const {pause,parts}=run(rows);
  assert.equal(pause(0,1),0);
  assert.ok(pause(2,3)<70);
  assert.equal(parts[4].partner,"C");
});

test("joy warms narration but does not cross a chapter heading",()=>{
  const rows=scene(["A","We won!"],[N,"The crowd rose."],[N,"Chapter 2"],[N,"The door opened."]);
  rows[2].passage.heading=true;
  const {moods,pause}=run(rows);
  assert.deepEqual(moods,["delighted","warm","natural","natural"]);
  assert.ok(pause(1,2)>1000);
});

test("broad motivations do not turn quiet questions into celebrations or identifications into shouts",()=>{
  const {moods}=run(scene(["A","Are you dead?"],["B","That's him."]),
    [{from:0,pace:"quick",play:[{who:"A",action:"tease"},{who:"B",action:"warn"}]}]);
  assert.deepEqual(moods,["uncertain","tense"]);
});

test("a reply follows the intention in all three languages",()=>{
  for(const [warning,reply] of [["Jump!","Now?"],["भागो!","अभी?"],["పారిపో!","ఇప్పుడా?"]]){
    const {moods,parts}=run(scene(["A",warning],["B",reply]));
    assert.deepEqual(moods,["urgent","tense"]);
    assert.equal(rhythm(parts[0]),"quick");
  }
});

test("the same approved line keeps its actor and changes delivery after a saved plan",async()=>{
  const old=globalThis.fetch,audio=globalThis.Audio;
  try {
    const calls=[];
    globalThis.Audio=class {duration=1; set src(value){if(value) queueMicrotask(()=>this.onloadedmetadata());}};
    globalThis.fetch=async (_,options)=>{calls.push(JSON.parse(options.body));return new Response("mock")};
    for(const [pace,action] of [["quick","press"],["slow","comfort"]]){
      const {parts,passages}=run(scene(["Mira","Listen to me."]),[{from:0,pace,play:[{who:"Mira",action}]}]);
      const book=structuredClone({parts,passages,assignments:[],clips:[],durations:[],language:"en"});
      await nextStep(book,"offline",new AbortController().signal);
    }
    assert.equal(calls.length,2);
    assert.equal(calls[0].voice,calls[1].voice);
    assert.ok(calls[0].pace>calls[1].pace && calls[0].loudness>calls[1].loudness);
    for(const call of calls){
      assert.equal(call.text,"Listen to me.");
      assert.equal(call.direction,undefined);
    }
  } finally {globalThis.fetch=old;if(audio)globalThis.Audio=audio;else delete globalThis.Audio;}
});

test("the same question can carry each supplied intent without punctuation choosing it", () => {
  for (const intent of inflections) {
    const rows = scene(["A", "Are you coming?"] );
    Object.assign(rows[0].part, interpret(intent));
    const { parts, voice } = run(rows);
    const { pace, loudness, temperature, pause } = performance[intent];
    assert.equal(parts[0].direction.intent, intent);
    assert.equal(parts[0].direction.pause, pause);
    assert.deepEqual(voice(0), { pace, loudness, temperature });
  }
});

test("a whisper suppresses loud delivery and an earlier actor's cue cannot leak to a new speaker", () => {
  const rows = scene(["A","Run!","hushed"],["B","Stay."]);
  rows[0].part.intent = "angry";
  const { parts, voice } = run(rows);
  assert.equal(parts[0].reading,"hushed");
  assert.ok(voice(0).loudness < 1);
  assert.ok(parts.every(p => !p.direction.intent));
});

test("a model cue survives preparation checkpoints, script review and replay into the speech request", async () => {
  const original = globalThis.fetch, audio = globalThis.Audio;
  const signal = new AbortController().signal;
  const text = '"Are you coming?" asked Aria. "Yes!" said Tomas.';
  try {
    globalThis.Audio = class {
      duration = 1;
      set src(value) { if (value) queueMicrotask(() => this.onloadedmetadata()); }
    };
    const requests = [];
    for (const intent of ["threatening","confident"]) {
      const calls = [];
      // Both the app route and SDK transport run locally. There is no network fallback.
      globalThis.fetch = async (url, options) => {
        if (url === "/api/narrate") return POST(new Request("http://localhost/api/narrate", options));
        const body = JSON.parse(options.body);
        if (body.text) {
          requests.push(body);
          calls.push("speech");
          return Response.json({ audios: [btoa("offline audio")] });
        }
        const schema = body.response_format.json_schema;
        calls.push(schema.name);
        let data;
        if (schema.name === "scene") {
          const props = schema.schema.properties;
          const ids = Object.keys(props.speakers.properties);
          data = {
            genre: "fiction",
            cast: ["Aria","Tomas"].map(name => ({name, aliases:[], age:"adult", tone:"neutral", voiceHint:"unknown"})),
            speakers: { [ids[0]]:"Aria", [ids[1]]:"Tomas" },
          };
          if (props.readings) {
            assert.ok(props.readings.properties[ids[0]].enum.includes(intent));
            data.readings = { [ids[0]]:intent, [ids[1]]:"delighted" };
          }
        } else if (schema.name === "memory") {
          data = { bond:[], goal:[], conflict:[], secret:[], resolved:[], plan:[] };
        } else {
          assert.equal(schema.name, "play");
          const prompt = JSON.parse(body.messages[1].content);
          data = { turns:prompt.turns.map(({speaker,text},id) => ({id,to:id,speaker,text})) };
        }
        return Response.json({ id:"offline", object:"chat.completion", created:1, model:body.model,
          choices:[{index:0, finish_reason:"stop", message:{role:"assistant", content:JSON.stringify(data)}}] });
      };
      let book = await extractStory(new File([text],"scene.txt"), "en",signal);
      book.stage = true;
      for (let step=0; step<3; step++) {
        await nextStep(book,"offline",signal);
        book = structuredClone(book);
      }
      book.parts = direct(book.parts, book.passages, book.clips.length);
      assert.equal(book.parts[0].speaker,"Aria");
      assert.equal(book.parts[0].direction.intent,intent);
      await nextStep(book,"offline",signal);
      assert.deepEqual(calls,["scene","scene","scene","memory","play","speech"]);
      const request = requests.at(-1);
      assert.equal(request.text,"Are you coming?");
      assert.equal(request.pace,performance[intent].pace);
      assert.equal(request.loudness,performance[intent].loudness);
      assert.equal(request.temperature,performance[intent].temperature);
      assert.equal(request.intent,undefined);
    }
    assert.equal(requests[0].speaker,requests[1].speaker);
    assert.notEqual(requests[0].pace,requests[1].pace);
  } finally {
    globalThis.fetch = original;
    if (audio) globalThis.Audio = audio;
    else delete globalThis.Audio;
  }
});
