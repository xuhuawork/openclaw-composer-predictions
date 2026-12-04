import assert from "node:assert/strict";
import { test } from "node:test";
import { createPredictor, validateInput, method } from "../src/index.js";
import { DEFAULT_SETTINGS, normalizeSettings, readTurn, parseSuggestions } from "../src/core.js";
const fixture = {suggestions:[
  {label:"先验证结果",prompt:"请核对导出的镜头表。",kind:"verify"},
  {label:"修改分镜",prompt:"把第三场拆成三个镜头。",kind:"refine"},
]};
function harness() {
  const state={reads:[],calls:[],closed:false,sessionId:"generation-a",messages:[
    {role:"user",content:"请整理分镜表"},
    {role:"assistant",content:[{type:"thinking",thinking:"never expose this"},{type:"text",text:"Here is the shot list."}]},
    {role:"toolResult",content:"SECRET_TOOL_OUTPUT"},
  ]};
  const dispatch=async(method,params)=>{state.reads.push({method,params});return state.denied ? {ok:false,error:{message:"denied"}} : {ok:true,payload:{sessionId:state.sessionId,messages:state.messages}};};
  const api={runtime:{config:{current:()=>({})},llm:{complete:async(params)=>{state.calls.push(params);return {text:JSON.stringify(fixture),stopReason:"stop"};}}}};
  const params={sessionKey:"agent:main:sample",agentId:"main",refresh:false};
  const context={client:{connId:"test"},assertCurrent:()=>{if(state.closed)throw Error("closed");}};
  const predict=createPredictor(api,dispatch);
  return {state,context,api,params,predict:(options,ctx=context)=>predict({...params,...options},ctx)};
}
test("uses authorized history, isolated inference, latest user language, and no tool/draft content",async()=>{
  const h=harness();
  const r=await h.predict({refresh:false},h.context);
  assert.equal(r.locale,"zh-CN"); assert.equal(r.suggestions.length,2);
  assert.deepEqual(h.state.reads[0],{method:"chat.history",params:{sessionKey:"agent:main:sample",agentId:"main",limit:32,maxBytes:65536,toolResultMaxChars:1}});
  assert.equal(h.state.calls.length,1);
  assert.match(h.state.calls[0].systemPrompt,/Chinese/);
  assert.match(h.state.calls[0].messages[0].content,/Here is the shot list/);
  assert.doesNotMatch(h.state.calls[0].messages[0].content,/SECRET_TOOL_OUTPUT|never expose this/);
});
test("reuses the same turn, refreshes explicitly, and separates owner/session generations",async()=>{
  const h=harness();
  await h.predict({refresh:false},h.context);
  await h.predict({refresh:false},h.context);
  assert.equal(h.state.calls.length,1);
  await h.predict({refresh:true},h.context);
  assert.equal(h.state.calls.length,2);
  h.state.sessionId="generation-b";
  await h.predict({refresh:false},h.context);
  h.context.client.connId="other";
  await h.predict({refresh:false},h.context);
  assert.equal(h.state.calls.length,4);
});
test("deduplicates concurrent requests on the same turn",async()=>{
  const h=harness();
  await Promise.all(Array.from({length:5},()=>h.predict({refresh:false},h.context)));
  assert.equal(h.state.calls.length,1);
});
test("does not infer for user-only history or unauthorized session",async()=>{
  const h=harness();
  h.state.messages.push({role:"user",content:"正在等待回复"});
  assert.equal((await h.predict({refresh:false},h.context)).ready,false);
  assert.equal(h.state.calls.length,0);
  h.state.denied=true;
  await assert.rejects(h.predict({refresh:false},h.context),/denied/);
  assert.equal(h.state.calls.length,0);
});
test("rejects a completed request once caller authority ends",async()=>{
  const h=harness();
  h.api.runtime.llm.complete=async()=>{h.state.closed=true;return {text:JSON.stringify(fixture)};};
  await assert.rejects(h.predict({refresh:false},h.context),/closed/);
});
test("bounds retained user/assistant text and sanitizes malformed predictions",()=>{
  const messages=Array.from({length:12},(_,i)=>({role:i%2?"assistant":"user",content:"marker"+i+"-"+"a".repeat(2500)}));
  const chat=readTurn(messages,true).conversation;
  assert.ok(chat.replace(/(?:^|\n\n)(?:USER|ASSISTANT): /g,"").length<=12000);
  assert.ok(!chat.includes("marker0-"));
  const r=parseSuggestions(JSON.stringify({suggestions:[{prompt:"请检查导出后的全部字段和镜头时间码是否对齐。",label:"标签",kind:"unknown"},{prompt:"请检查导出后的全部字段和镜头时间码是否对齐。"},{prompt:"a".repeat(241)},...fixture.suggestions]}));
  assert.equal(r.length,3); assert.equal(r[0].kind,"ask");
  assert.equal(r[0].label,"请检查导出后的全部字段和镜头时间码是否对齐。");
});

test("official SDK registers a scoped RPC; bounded input rejects browser draft injection",async()=>{
  const entry=(await import("../src/index.js")).default;
  let registration;
  entry.register({id:entry.id,runtime:{},registerGatewayMethod(name,handler,options){registration={name,handler,options};}});
  assert.equal(registration.name,method);
  assert.deepEqual(registration.options,{scope:"operator.write",sessionAccess:{mode:"write"}});
  assert.throws(()=>validateInput({sessionKey:"a",agentId:"main",refresh:false,draft:"unexpected"}),/Invalid/);
  assert.throws(()=>validateInput({sessionKey:"",agentId:"main",refresh:false}),/Invalid/);
});
test("no inference after the requesting authority expires",async()=>{
  const h=harness();h.state.closed=true;
  await assert.rejects(h.predict({refresh:false}),/closed/);
  assert.equal(h.state.reads.length,0);assert.equal(h.state.calls.length,0);
});
test("model errors cannot become usable suggestions",async()=>{
 const h=harness();h.api.runtime.llm.complete=async()=>({text:JSON.stringify(fixture),stopReason:"error"});
 await assert.rejects(h.predict({refresh:false}),/model failed/);
});

test("multi-agent gateways fail before inference instead of requesting an override",async()=>{
 const h=harness();h.api.runtime.config.current=()=>({agents:{list:[{id:"main"},{id:"other"}]}});
 await assert.rejects(h.predict({refresh:false}),/sole configured agent/);
 assert.equal(h.state.calls.length,0);
});

test("configured Codex uses fresh isolated runtime without model/auth overrides",async()=>{
 const h=harness();h.api.runtime.config.current=()=>({agents:{defaults:{model:{primary:"openai/gpt-5.6-terra"},models:{"openai/gpt-5.6-terra":{agentRuntime:{id:"codex"}}}}}});
 await h.predict({refresh:false});const p=h.state.calls[0];
 assert.equal(p.execution.mode,"isolated-agent-runtime");assert.equal(p.model,undefined);assert.equal(p.agentId,undefined);assert.equal(p.execution.authProfileId,undefined);
});

test("normalizes each settings field independently and strips unknown properties", () => {
  for (const value of [undefined, null, "invalid", [], {}]) {
    assert.deepEqual(normalizeSettings(value), DEFAULT_SETTINGS);
  }
  assert.deepEqual(normalizeSettings({
    count:"2", layout:"two", lines:9, trigger:"manual", draftPolicy:"append",
    showShortcutBadges:false, language:"ja", enabled:true, extra:"value",
  }), {
    count:4, layout:"two", lines:2, trigger:"manual", draftPolicy:"append",
    showShortcutBadges:false, language:"auto",
  });
  const custom = {count:2, layout:"single", lines:0, trigger:"manual", draftPolicy:"replace", showShortcutBadges:false, language:"en"};
  assert.deepEqual(normalizeSettings(custom), custom);
});

test("validates optional RPC settings and accepts old requests with neither field", () => {
  const { params } = harness();
  assert.deepEqual(validateInput(params), params);
  for (const count of [0, 1, 5, 2.5, "2", null, undefined]) {
    assert.throws(() => validateInput({...params, count}), /Invalid/);
  }
  for (const language of ["zh-CN", "ja", true, null, undefined]) {
    assert.throws(() => validateInput({...params, language}), /Invalid/);
  }
});

test("count drives the prompt, parser cap, and both cached and concurrent request isolation", async () => {
  const h = harness();
  h.api.runtime.llm.complete = async params => {
    h.state.calls.push(params);
    return {text:JSON.stringify(["one", "one", "two", "three", "four", "five"])};
  };
  const counts = [2, 3, 4, 2];
  const results = await Promise.all(counts.map(count => h.predict({count})));
  assert.deepEqual(results.map(result => result.suggestions.length), counts);
  for (const [index, count] of [2, 3, 4].entries()) {
    assert.match(h.state.calls[index].systemPrompt, new RegExp(`offer ${count} distinct`));
  }
  assert.equal((await h.predict({count:2})).suggestions.length, 2);
  assert.equal((await h.predict()).suggestions.length, 4);
  assert.equal(h.state.calls.length, 3);
  await h.predict({count:2, refresh:true});
  assert.equal(h.state.calls.length, 4);
});

test("language overrides user prose and isolates cache entries by requested language", async () => {
  const h = harness();
  assert.equal((await h.predict()).locale, "zh-CN");
  assert.match(h.state.calls[0].systemPrompt, /matching the user's Simplified Chinese or Traditional Chinese/);
  assert.equal((await h.predict({language:"en"})).locale, "en");
  assert.match(h.state.calls[1].systemPrompt, /point of view in English/);
  assert.equal((await h.predict({language:"zh"})).locale, "zh-CN");
  assert.match(h.state.calls[2].systemPrompt, /point of view in Simplified Chinese \(中文\)/);
  await h.predict({language:"auto"});
  await h.predict({language:"en"});
  await h.predict({language:"zh"});
  assert.equal(h.state.calls.length, 3);
  h.state.messages[0].content = "Please organize the shot list.";
  await h.predict({language:"zh"});
  assert.match(h.state.calls[3].systemPrompt, /point of view in Simplified Chinese/);
});
