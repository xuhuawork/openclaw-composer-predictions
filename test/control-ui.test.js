import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {JSDOM} from "jsdom";
const manifest=JSON.parse(readFileSync(new URL("../openclaw.plugin.json",import.meta.url),"utf8"));
const plugin=(await import(new URL("../"+manifest.controlUi.entry,import.meta.url))).default;
const result={locale:"zh-CN",ready:true,suggestions:[{id:"1",label:"先验证结果",prompt:"请核对导出的镜头表。",kind:"verify"},{id:"2",label:"细化分镜",prompt:"细化第三场。",kind:"refine"}]};
const tick=()=>new Promise(r=>setTimeout(r,0));
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
function harness(customRequest, nativeSurface = false) {
  const dom=new JSDOM("<main></main>",{url:"https://test.invalid",pretendToBeVisual:true});
  globalThis.document=dom.window.document;
  globalThis.Element=dom.window.Element;
  const container=document.querySelector("main");
  const state={request:[],draft:"",writes:[],sends:0,event:new Map(),listeners:new Set(),connected:true};
  const ctrl=new AbortController(); const editor=document.createElement("textarea");
  const surface=document.createElement("div"); surface.className="agent-chat__input";
  const host={
    pluginId:plugin.id,signal:ctrl.signal,locale:"zh-CN",
    connection:{get connected(){return state.connected;},canWrite:true},
    sessions:{normalizeKey:k=>k},
    ui:{registerReplacement:r=>{state.replacement=r;return ()=>{};}},
    request:async(method,params)=>{state.request.push({method,params});return customRequest ? customRequest(method,params) : {ok:true,result};},
    onEvent:(name,cb)=>{state.event.set(name,cb);return ()=>state.event.delete(name);},
    subscribe:cb=>{state.listeners.add(cb);return ()=>state.listeners.delete(cb);},
  };
  function context(sessionKey="agent:main:a",props={}) {
    return {host,signal:ctrl.signal,presented:true,mountDefault(node){
        if (nativeSurface) { surface.append(editor); node.append(surface); return ()=>surface.remove(); }
        node.append(editor); return ()=>editor.remove();
      },
      props:{sessionKey,agentId:"main",draft:state.draft,sending:false,setDraft(text){state.writes.push(text); state.draft=text; editor.value=text; view.update(context(sessionKey));},send(){state.sends++},...props}};
  }
  plugin.activate(host);const view=state.replacement.mount(container,context());
  const h={state,ctrl,view,editor,container,dom,surface,
    toggle:()=>container.querySelector('[data-prediction-toggle]'),
    refresh:()=>container.querySelector('[data-prediction-refresh]'),
    chips:()=>[...container.querySelectorAll('[data-prediction-chip]')],
    change:(key,props)=>view.update(context(key,props)),
    event:(value)=>state.event.get("chat")(value),
    close:()=>{ctrl.abort(); dom.window.close();},
  };return h;
}
test("built-in editor remains, opt-in generates, four controls only fill drafts",async()=>{
  const h=harness();
  try {
    assert.equal(h.container.querySelector("textarea"),h.editor);
    assert.equal(h.state.request.length,0);
    h.toggle().click(); await tick();
    assert.equal(h.chips()[0].textContent,"请核对导出的镜头表。");
    assert.equal(h.container.querySelector(".occp-chips").dataset.count,"2");
    assert.match(h.chips()[0].nextElementSibling.textContent,/请核对导出的镜头表/);
    h.chips()[0].click();
    assert.deepEqual(h.state.writes,["请核对导出的镜头表。"]);
    assert.equal(h.state.sends,0);
    assert.deepEqual(h.state.request[0],{method:"openclaw-composer-predictions.prepare",params:{sessionKey:"agent:main:a",agentId:"main",refresh:false}});
  }finally{h.close();}
});
test("existing drafts survive first click, different candidate, and editing during confirmation",async()=>{
  const h=harness();
  try{
    h.toggle().click(); await tick();
    h.state.draft="My old draft";h.editor.value=h.state.draft;h.change();
    h.chips()[0].click();
    assert.equal(h.state.writes.length,0);
    assert.match(h.container.querySelector(".occp-guard").textContent,/5 秒/);
    h.chips()[1].click();
    assert.equal(h.state.writes.length,0);
    h.state.draft="Modified old draft";h.editor.value=h.state.draft;h.change();
    h.chips()[1].click();
    assert.equal(h.state.writes.length,0);
    h.chips()[1].click();
    assert.deepEqual(h.state.writes,["细化第三场。"]); assert.equal(h.state.sends,0);
  }finally{h.close();}
});
test("shortcut works in composer, ignores IME, and refresh preserves disabled old suggestions",async()=>{
  let finish;
  const h=harness((_method,params)=>params.refresh ? new Promise(r=>{finish=r;}) : {ok:true,result});
  try{
    h.toggle().click(); await tick(); h.editor.focus();
    const send=(code,isComposing=false)=>h.editor.dispatchEvent(new h.dom.window.KeyboardEvent("keydown",{code,altKey:true,isComposing,bubbles:true,cancelable:true}));
    send("Digit1",true);
    assert.equal(h.state.writes.length,0);
    send("Digit1");assert.equal(h.state.writes.length,1);
    send("KeyR");
    assert.equal(h.chips().length,2);assert.ok(h.chips()[0].disabled);
    finish({ok:true,result});await tick();
    assert.equal(h.chips()[0].disabled,false);
    assert.equal(h.state.sends,0);
  }finally{h.close();}
});
test("late results from a different session never render, no inference for a streamed delta",async()=>{
  let old;
  const h=harness((_m,params)=>params.sessionKey.endsWith(":a") ? new Promise(r=>{old=r;}) : {ok:true,result});
  try{
    h.toggle().click(); await tick();
    h.change("agent:main:b");
    old({ok:true,result:{...result,suggestions:[{...result.suggestions[0],label:"stale"}]}});
    await tick();assert.equal(h.chips().length,0);
    await wait(150);assert.equal(h.chips().length,0);
    h.toggle().click();await tick();assert.equal(h.chips()[0].textContent,"请核对导出的镜头表。");
    const n=h.state.request.length;
    h.event({sessionKey:"agent:main:b",state:"delta",runId:"1"});
    assert.equal(h.chips().length,0);
    await wait(150);assert.equal(h.state.request.length,n);
    h.event({sessionKey:"agent:main:b",state:"final",runId:"1"});
    await wait(150);assert.equal(h.state.request.length,n+1);assert.equal(h.chips().length,2);
  }finally{h.close();}
});


test("the strip is inside the real editor surface when present and reattaches after a native remount",async()=>{
  const h=harness(undefined,true);
  try{
    const strip=h.container.querySelector("[data-composer-predictions]");
    assert.equal(strip.parentElement,h.surface);
    assert.ok(strip.hasAttribute("data-occp-integrated"));
    const fresh=h.dom.window.document.createElement("div");fresh.className="agent-chat__input";
    h.surface.replaceWith(fresh);
    await tick();
    assert.equal(strip.parentElement,fresh);
    fresh.remove();
    await tick();
    assert.equal(strip.parentElement.className,"occp-mount");
    assert.equal(strip.hasAttribute("data-occp-integrated"),false);
  }finally{h.close();}
});

test("real host stale props cannot overwrite live editor; any edit resets confirmation",async()=>{
 const h=harness();try{
  h.toggle().click();await tick();
  h.editor.value="Live unsaved draft"; // deliberately no context update
  h.chips()[0].click();assert.equal(h.state.writes.length,0);
  h.editor.dispatchEvent(new h.dom.window.Event("input",{bubbles:true}));
  h.chips()[0].click();assert.equal(h.state.writes.length,0);
  h.chips()[0].click();assert.equal(h.state.writes.length,1);
  h.chips()[1].click();assert.equal(h.state.writes.length,1);
  h.chips()[1].click();assert.equal(h.state.writes.length,2);
  assert.equal(h.state.sends,0);
 }finally{h.close();}
});
test("ambiguous or missing editor fails closed",async()=>{
 const h=harness();try{
  h.toggle().click();await tick();h.editor.remove();
  h.chips()[0].click();assert.equal(h.state.writes.length,0);
 }finally{h.close();}
});
