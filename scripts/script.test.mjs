import test from "node:test";
import assert from "node:assert/strict";
import { checkScript, continuity, polishDialogue, reviewScene, sceneGenre, spokenEdit, stageCast } from "../lib/script.ts";
import { extractStory, prepareScene, nextClip } from "../lib/narration.ts";

const slots = [
  {speaker:"Narrator",fixed:false,text:"The courier asked to enter."},
  {speaker:"Guard",fixed:true,text:"The gate is closed."},
  {speaker:"Courier",fixed:true,text:"I have 2 letters."},
  {speaker:"Guard",fixed:true,text:"Then be quick."},
];
const draft = [{speaker:"Courier",text:"Please, let me through."}, {speaker:"Guard",text:"We're closed."},
  {speaker:"Courier",text:"I've got 2 letters!"}, {speaker:"Guard",text:"Go on, hurry!"}];

test("reported speech becomes a line, with the actor's identity locked on replies", () => {
  assert.deepEqual(checkScript(slots,draft,"en"),draft);
  const changed = structuredClone(draft);
  changed[2].speaker = "Guard";
  assert.deepEqual(checkScript(slots,changed,"en"),[draft[0],draft[1],null,draft[3]]);
});

test("replace only the unreliable line when the surrounding turns work", () => {
  for (const text of ["The Guard refuses to open the gate.","[slowly] We're closed.","Guard: Sorry.",
    "No no no no.","He explains the gate is shut.","We're closed,","Pay 5 coins.",""]) {
    const changed = structuredClone(draft);
    changed[1].text = text;
    assert.deepEqual(checkScript(slots,changed,"en"),[draft[0],null,draft[2],draft[3]],text);
  }
  assert.deepEqual(checkScript(slots,[null,null,...draft.slice(2)],"en"),[null,null,...draft.slice(2)]);
});

test("a persisted scene survives speech failure without another writer or cast request", async () => {
  const old = globalThis.fetch;
  const signal = new AbortController().signal;
  const book = await extractStory(new File(['"Stop!" said Mira. "Why?" asked Hale.'],"test.txt"),"en",signal);
  book.stage = true;
  const calls = [];
  try {
    globalThis.fetch = async (_,options) => {
      const d = JSON.parse(options.body);
      if (d.lines) {
        calls.push("cast");
        return Response.json({cast:["Mira","Hale"].map(name=>({name,aliases:[]})),
          lines:d.lines.map((text,i)=>({text,speaker:d.dialogue.includes(i)?(i?"Hale":"Mira"):"Narrator",reading:"natural"}))});
      }
      if (d.turns) {
        calls.push("writer");
        return Response.json({script:d.turns.map((t,i)=>({speaker:t.speaker,text:i?"What happened?":"Wait!"}))});
      }
      if (d.remember) { calls.push("memory"); return new Response(null,{status:502}); }
      calls.push("speech");
      return new Response(null,{status:429});
    };
    await prepareScene(book,"placeholder",signal);
    assert.equal(book.clips.length,0);
    assert.equal(book.parts[0].say,"Wait!");
    for (let i=0;i<2;i++) await assert.rejects(nextClip(structuredClone(book),"placeholder",signal),/credits/);
    assert.deepEqual(calls,["cast","memory","writer","speech","speech"]);
  } finally { globalThis.fetch = old; }
});

test("local edits respect stressed auxiliaries, unknown actors and language", () => {
  const scene = [{speaker:"Narrator",text:"Mira complimented him on his beautiful painting.",fixed:false},
    {speaker:"Mira",fixed:true,text:"You are as ready as I am today."},
    {speaker:"Hale",fixed:true,text:"What is your name?"}];
  const edit = spokenEdit(scene,"en");
  assert.deepEqual(edit[0],{speaker:"Mira",text:"What a beautiful painting!"});
  assert.equal(edit[1].text,"You're as ready as I am today.");
  assert.equal(edit[2].text,"What's your name?");
  scene[0].text = "Ben complimented him on his beautiful painting.";
  assert.equal(spokenEdit(scene,"en")[0],null);
  assert.deepEqual(spokenEdit(scene,"te"),[null,null,null]);
});

test("classify before writing, including older analyses and factual dialogue", () => {
  const passages = [{source:"Hello",dialogue:true},{source:"said the King."},{source:"Why?",dialogue:true},{source:"asked the Raven."}];
  const parts = ["King","Narrator","Raven","Narrator"].map(speaker=>({speaker,text:""}));
  assert.equal(sceneGenre(passages,parts),"fiction");
  assert.equal(sceneGenre(passages,parts,["nonfiction","nonfiction","fiction"]),"nonfiction");
  assert.equal(sceneGenre(passages,parts,["fiction","fiction","uncertain"]),"fiction");
  passages[1].source = "Worked example. The student asked.";
  assert.equal(sceneGenre(passages,parts),"nonfiction");
  assert.equal(sceneGenre([],[],["uncertain"]),"uncertain");
});

const scene = (...lines) => lines.map(([speaker,text])=>({speaker,text,fixed:speaker!=="Narrator"}));

test("an observation stays narrated, but a named request can be acted", () => {
  const source = scene(["Narrator","Mira noticed the latch."],["Narrator","Mira asked for help."],
    ["Mira","Please?"],["Ben","All right."]);
  const cast = stageCast(source,spokenEdit(source,"en"));
  assert.deepEqual(cast.map(p=>p.speaker),["Narrator","Mira","Mira","Ben"]);
  assert.ok(cast.every(p=>p.fixed));
  const draft = scene(["Ben","Of course."],["Ben","I'll help."],["Mira","Please?"],["Ben","All right."]);
  const checked = checkScript(cast,draft,"en");
  assert.deepEqual(checked.slice(0,2),[null,null]);
});

test("restore the observation and its question when the answer jumped ahead",()=>{
  const source = scene(["Narrator","She spotted a brass key."],["A","Whose brass key is this?"],["B","Mine."]);
  const draft = scene(["Narrator","She stopped."],["A","Yours?"],["B","Mine."]);
  const rejected={};
  const {result}=continuity(source,draft,rejected);
  assert.deepEqual(result,[null,null,draft[2]]);
  assert.deepEqual(rejected,{0:"missing_setup",1:"missing_question_subject"});
});

test("recover a displaced exchange only when multiple anchors agree",()=>{
  const source=scene(["A","Where?"],["B","Outside."],["A","Did the red bicycle vanish?"],["B","Someone broke the padlock."]);
  const draft=scene(["A","The red bicycle vanished?"],["B","They broke the padlock."],["A","Fine."],["B","Go away."]);
  const {result,recovered}=continuity(source,draft,{});
  assert.deepEqual(result,[null,null,draft[0],draft[1]]);
  assert.deepEqual(recovered,{2:0,3:1});
  draft[1]=null;
  const single=continuity(source,draft,{});
  assert.deepEqual(single.recovered,{});
  assert.equal(single.result[0],null);
});

test("check repetition across restored turns without silencing deliberate repeats",()=>{
  const source=scene(["A","There are candles, flowers and ribbons."],["B","How much?"],["A","Ten dollars."]);
  const repeat={speaker:"A",text:"Flowers, ribbons and candles."};
  const {result}=continuity(source,[null,null,repeat],{});
  assert.equal(result[2],null);
  source[2]=source[0];
  assert.equal(continuity(source,[null,null,repeat],{}).result[2],repeat);
});

test("a merged introduction cannot play twice",()=>{
  const source=scene(["Narrator","Night fell."],["Narrator","A silver carriage approached."]);
  const draft=scene(["Narrator","Night fell. A silver carriage approached."]);
  assert.equal(continuity(source,[draft[0],null],{}).result[0],null);
});

test("an echo needs the previous actor's words, and a refusal keeps its negative",()=>{
  const source=scene(["Jo","Snow again."],["Ava","What! Snow!"],["Jo","I would not go out."],["Jo","What! Snow!"]);
  const before=structuredClone(source);
  const edit=polishDialogue(source,source,[],"en");
  assert.deepEqual(edit.map(t=>t.text),["Snow again.","Snow?","I wouldn't go out.","What! Snow!"]);
  assert.deepEqual(source,before);
  assert.deepEqual(edit.map(t=>t.speaker),source.map(t=>t.speaker));
  assert.deepEqual(polishDialogue(source,source,[],"hi"),source);
});

test("a conversational offer requires an actual shared description",()=>{
  const source=scene(["Jo","You look confident."],["Ava","You can be as confident as I am. Try this."],["Jo","How?"]);
  assert.equal(polishDialogue(source,source,[],"en")[1].text,"You can be, too. Try this.");
  source[0].text="You look worried.";
  assert.equal(polishDialogue(source,source,[],"en")[1].text,source[1].text);
});

test("rejected offers and narrator drafts cannot supply any words to polishing",()=>{
  const source=scene(["Narrator","A lonely child stood beside a fountain waiting for a friend."],
    ["Narrator","A dancing bear appeared beyond the bridge carrying a drum."],
    ["Jo","In return you get milk, apples, pears, bread, beans, and tea."]);
  const draft=scene(["Narrator","A lonely child waits. A dancing bear appears. Jo is the thief."],
    ["Jo","You get milk, apples, pears, bread, and tea."]);
  const {result}=continuity(source,checkScript(source,draft,"en"),{});
  assert.deepEqual(polishDialogue(source,result,[],"en").map(t=>t.text),source.map(t=>t.text));
});

test("a visible clue gets a separate beat before the question, without changing dialogue",()=>{
  const prose="Mira was so relieved to hear the news that she almost smiled. Then she noticed the latch was loose and the paint was scratched.";
  const source=scene(["Narrator",prose],["Mira","Who touched the latch?"]);
  const out=polishDialogue(source,source,[],"en");
  assert.equal(out[0].text,"Mira almost smiles. Then she notices the latch is loose. The paint is scratched.");
  assert.equal(out[1].text,source[1].text);
  assert.equal(polishDialogue(source,source,[],"hi")[0].text,prose);
  source[1].text="Where is Ben?";
  assert.equal(polishDialogue(source,source,[],"en")[0].text,prose);
});

const review=(source, lines, language="en", disclose=()=>({}), spans=source.map(s=>[s.text])) =>
  reviewScene(source,source.map(s=>({...s,fixed:true})),lines,spans,language,disclose);

test("final review keeps clean acting, restores missing beats and rejects invented narration",()=>{
  const source=scene(["Narrator","The dancing bear appeared."],["Jo","Hide the lantern. Lock the gate."],["Kai","I will help."]);
  const draft=scene(["Narrator","The dancing bear appeared. Jo is the thief."],["Jo","Hide the lantern."],["Kai","I'll help."]);
  const result=review(source,draft,"en",()=>({}),[[source[0].text],["Hide the lantern.","Lock the gate."],[source[2].text]]);
  assert.deepEqual(result.rejected,{0:"unsupported_narration",1:"missing_beat"});
  assert.deepEqual(result.lines.map(l=>l.text),[source[0].text,source[1].text,"I'll help."]);
});

test("final review checks disclosures again after a line falls back",()=>{
  const source=scene(["Jo","Take it."],["Kai","Wait."]);
  const draft=scene(["Jo","Take this."],["Kai","Wait here."]);
  const result=review(source,draft,"en",lines=>lines[0].text==="Take it."?{1:"unknown_to_speaker"}:{0:"early_disclosure"});
  assert.deepEqual(result.rejected,{0:"early_disclosure",1:"unknown_to_speaker"});
});

test("final review protects negatives across languages and rejects lost conditions and stage directions",()=>{
  for (const [lang,a,b] of [["en","I can't leave.","I can leave."],["hi","मैं नहीं जाऊँगा।","मैं जाऊँगा।"],["te","ఇది కాదు.","ఇది."]]) {
    assert.equal(review(scene(["Jo",a]),scene(["Jo",b]),lang).rejected[0],"changed_negation");
  }
  const source=scene(["Jo","Go only if I call."],["Kai","Wait."]);
  const result=review(source,scene(["Jo","Go when I call."],["Kai","Wait. SFX: thunder."]));
  assert.deepEqual(result.rejected,{0:"lost_condition",1:"read_aloud"});
});

test("a short greeting cannot silently become an order",()=>{
  const source=scene(["Mira","Hello!"],["Hale","Goodbye!"]);
  const result=review(source,scene(["Mira","Stay!"],["Hale","Too late."]));
  assert.deepEqual(result.rejected,{0:"changed_reply",1:"changed_reply"});
});
