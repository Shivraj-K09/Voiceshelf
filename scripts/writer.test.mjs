import test from "node:test";
import assert from "node:assert/strict";
import { parsePlay } from "../lib/writer.ts";
import { checkScript } from "../lib/script.ts";
import { POST } from "../app/api/narrate/route.ts";

const source = ["Narrator","Wolf","House Dog"].map((speaker,i)=>({
  speaker,fixed:i!==0, text:["The gate opened.","Can you leave?","Not always."][i],cue:"natural"
}));
const valid = {turns:source.map(({speaker,text},id)=>({id,speaker,text}))};
const choice = (content,finish_reason="stop")=>({index:0,finish_reason,message:{role:"assistant",content}});
const read = obj=>parsePlay(source,choice(JSON.stringify(obj)));

test("failure reports distinguish completion state, syntax, classification and shape",()=>{
  assert.equal(parsePlay(source).report.issue,"missing_choice");
  assert.equal(parsePlay(source,choice("", "length")).report.issue,"empty_content");
  assert.equal(parsePlay(source,choice("{")).report.issue,"invalid_json");
  assert.equal(read([]).report.issue,"invalid_root");
  assert.equal(read({turns:{}}).report.issue,"invalid_turns");
  assert.equal(read({turns:[]}).report.issue,"invalid_lines");
  assert.equal(read({...valid,kind:"other"}).report.accepted,3);
  assert.equal(parsePlay(source,choice(JSON.stringify(valid),"content_filter")).skip,true);
  assert.equal(read(valid).report.issue,null);
});

test("a truncated answer keeps complete numbered turns, even with quoted braces",()=>{
  const data = structuredClone(valid);
  data.turns[0].text='A sign reads "}".';
  const json=JSON.stringify(data);
  const {script,report}=parsePlay(source,choice(json.slice(0,-10),"length"));
  assert.deepEqual(script,[{speaker:"Narrator",text:data.turns[0].text},{speaker:"Wolf",text:source[1].text},null]);
  assert.equal(report.finish,"length");
  assert.equal(report.issue,"invalid_json");
  assert.deepEqual(report.rejected,{2:"missing_turn"});
});

test("missing, switched and summary lines fail separately, without shifting actors",()=>{
  const data = structuredClone(valid);
  data.turns.shift();
  data.turns[0].speaker="House Dog";
  data.turns[1].text="The House Dog explains the rules.";
  const {script,report}=read(data);
  checkScript(source,script,"en",report.rejected);
  assert.deepEqual(report.rejected,{0:"missing_turn",1:"wrong_actor",2:"summary"});
});

test("SDK sends explicit null in a single offline request. Reports keep counts only",async()=>{
  const original=globalThis.fetch;
  const calls=[];
  try {
    globalThis.fetch=async (_,opts)=>{
      calls.push(JSON.parse(opts.body));
      return Response.json({id:"test",object:"chat.completion",model:"sarvam-105b",created:1,
        choices:[choice(JSON.stringify(valid))],usage:{prompt_tokens:44,completion_tokens:79,total_tokens:123,
          completion_tokens_details:{reasoning_tokens:0}}});
    };
    const response=await POST(new Request("http://localhost/api/narrate",{method:"POST",body:JSON.stringify({
      key:"offline-test-only",language:"en",turns:source,context:[],ahead:[]})}));
    const {script,report}=await response.json();
    assert.equal(calls.length,1);
    assert.equal(calls[0].reasoning_effort,null);
    assert.deepEqual(calls[0].response_format.json_schema.schema.required,["turns"]);
    const format = calls[0].response_format.json_schema.schema.properties.turns;
    assert.equal(format.type,"array");
    assert.deepEqual(format.items.required,["id","to","speaker","text"]);
    assert.match(calls[0].messages[0].content,/ONLY compact JSON/);
    assert.deepEqual(JSON.parse(calls[0].messages[1].content).turns.map(t=>t.id),[0,1,2]);
    assert.deepEqual(script,source.map(({speaker,text})=>({speaker,text})));
    assert.deepEqual(report.tokens,{input:44,output:79,reasoning:0});
    assert.doesNotMatch(JSON.stringify(report),/offline-test-only|gate opened|Wolf/);
  } finally {globalThis.fetch=original;}
});

test("distinguish a nine-character prefix from the same prefix padded with whitespace",()=>{
  const prefix='{"turns":';
  const short=parsePlay(source,choice(prefix,"length")).report;
  const long=parsePlay(source,choice("  "+prefix+" ".repeat(4096),"length")).report;
  assert.equal(short.rawLength,9);
  assert.equal(long.contentLength,9);
  assert.equal(long.rawLength,4107);
  assert.equal(long.leadingWhitespace,2);
  assert.equal(long.trailingWhitespace,4096);
  assert.equal(long.whitespace,4098);
  assert.equal(long.issue,"invalid_json");
  assert.equal(parsePlay(source,choice(" \n\t")).report.issue,"whitespace_only");
});

test("IDs restore order and reject duplicates and out-of-range IDs without shifting lines",()=>{
  const [a,b,c]=valid.turns;
  assert.deepEqual(read({turns:[c,a,b]}).script,read(valid).script);
  const {script,report}=read({turns:[c,b,b,{...a,id:99},{...a,id:"0"}]});
  assert.equal(report.invalidIds,2);
  assert.deepEqual(report.rejected,{0:"missing_turn",1:"duplicate_id"});
  assert.equal(script[2].text,c.text);
  assert.equal(report.accepted,1);
});

test("every truncated prefix recovers only completely written turns",()=>{
  const rows=valid.turns.map(t=>({...t,text:'She said "Wait, ] }" and left. \\ '+t.text}));
  const json=JSON.stringify({turns:rows});
  const ends=rows.map(row=>json.indexOf(JSON.stringify(row))+JSON.stringify(row).length);
  for(let n=0;n<json.length;n++){
    const {report}=parsePlay(source,choice(json.slice(0,n),"length"));
    assert.equal(report.accepted,ends.filter(end=>end<=n).length);
  }
});
