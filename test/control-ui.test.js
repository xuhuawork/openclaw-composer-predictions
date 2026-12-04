import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {JSDOM} from "jsdom";
const manifest=JSON.parse(readFileSync(new URL("../openclaw.plugin.json",import.meta.url),"utf8"));
const plugin=(await import(new URL("../"+manifest.controlUi.entry,import.meta.url))).default;
const result={locale:"zh-CN",ready:true,suggestions:[{id:"1",label:"先验证结果",prompt:"请核对导出的镜头表。",kind:"verify"},{id:"2",label:"细化分镜",prompt:"细化第三场。",kind:"refine"}]};
const four = {...result, suggestions:[...result.suggestions, {id:"3",prompt:"核对第三个镜头。"}, {id:"4",prompt:"汇总修改记录。"}]};
const settingsKey = "openclaw-composer-predictions.settings";
const tick=()=>new Promise(r=>setTimeout(r,0));
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
function harness(customRequest, nativeSurface = false, { stored, locale = "zh-CN" } = {}) {
  const dom=new JSDOM("<main></main>",{url:"https://test.invalid",pretendToBeVisual:true});
  if (stored !== undefined) dom.window.localStorage.setItem(settingsKey, stored);
  globalThis.document=dom.window.document;
  globalThis.Element=dom.window.Element;
  const container=document.querySelector("main");
  const state={request:[],draft:"",writes:[],sends:0,event:new Map(),listeners:new Set(),connected:true};
  const ctrl=new AbortController(); const editor=document.createElement("textarea");
  const surface=document.createElement("div"); surface.className="agent-chat__input";
  const host={
    pluginId:plugin.id,signal:ctrl.signal,locale,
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
  plugin.activate(host);let view=state.replacement.mount(container,context());
  const h={state,ctrl,editor,container,dom,surface,
    toggle:()=>container.querySelector('[data-prediction-toggle]'),
    refresh:()=>container.querySelector('[data-prediction-refresh]'),
    chips:()=>[...container.querySelectorAll('[data-prediction-chip]')],
    grid:()=>container.querySelector(".occp-chips"),
    settings:()=>container.querySelector("[data-prediction-settings]"),
    panel:()=>container.querySelector("[data-prediction-settings-panel]"),
    choose:(key,value)=>h.panel().querySelector(`[data-prediction-setting-row="${key}"] [data-prediction-setting-value="${value}"]`).click(),
    selected:()=>h.chips().findIndex(card => card.hasAttribute("data-prediction-selected")),
    key:(target,key,modifiers={})=>{
      const event = new dom.window.KeyboardEvent("keydown",{key,bubbles:true,cancelable:true,...modifiers});
      target.dispatchEvent(event);
      return event.defaultPrevented;
    },
    edit:(draft)=>{state.draft=draft; editor.value=draft; h.change();},
    remount:()=>{view.dispose(); view=state.replacement.mount(container,context());},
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
    assert.deepEqual(h.state.request[0],{method:"openclaw-composer-predictions.prepare",params:{sessionKey:"agent:main:a",agentId:"main",refresh:false,count:4,language:"auto"}});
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

test("preferences survive remount with independent field defaults and ephemeral opt-in", async () => {
  const h = harness(undefined, false, {stored:JSON.stringify({
    count:"2", layout:"single", lines:0, trigger:"manual", draftPolicy:"append",
    showShortcutBadges:false, language:"en", enabled:true,
  })});
  try {
    assert.equal(h.toggle().getAttribute("aria-checked"), "false");
    assert.deepEqual([h.grid().dataset.layout,h.grid().dataset.lines,h.grid().dataset.shortcutBadges], ["single","0","false"]);
    h.settings().click();
    assert.equal(h.panel().querySelector('[data-prediction-setting-row="count"] [aria-pressed="true"]').textContent,"4");
    h.choose("count", 3);
    h.choose("lines", 1);
    h.panel().querySelector("input").click();
    const saved = {count:3,layout:"single",lines:1,trigger:"manual",draftPolicy:"append",showShortcutBadges:true,language:"en"};
    assert.deepEqual(JSON.parse(h.dom.window.localStorage.getItem(settingsKey)),saved);
    h.toggle().click();
    h.remount();
    assert.equal(h.toggle().getAttribute("aria-checked"), "false");
    assert.deepEqual([h.grid().dataset.layout,h.grid().dataset.lines,h.grid().dataset.shortcutBadges], ["single","1","true"]);
    assert.equal(h.state.request.length,0);
    h.toggle().click();
    h.refresh().click(); await tick();
    assert.deepEqual(h.state.request[0].params,{sessionKey:"agent:main:a",agentId:"main",refresh:true,count:3,language:"en"});
  } finally { h.close(); }
});

test("invalid JSON and unavailable storage fall back to usable per-mount settings", async () => {
  const h = harness(undefined, false, {stored:"{"});
  try {
    assert.equal(h.grid().dataset.lines,"2");
    Object.defineProperty(h.dom.window, "localStorage", {get(){ throw new Error("blocked"); }});
    h.remount();
    h.settings().click();
    h.choose("layout", "two");
    assert.equal(h.grid().dataset.layout,"two");
  } finally { h.close(); }
});

test("lower count immediately caps cards and shortcuts, higher count forces an automatic refresh", async () => {
  const h = harness(() => ({ok:true,result:four}));
  try {
    h.toggle().click(); await tick();
    assert.equal(h.chips().length, 4);
    assert.equal(h.chips()[3].querySelector("kbd").dataset.predictionBadge.slice(-1), "4");
    h.settings().click();
    h.choose("count", 2);
    h.choose("layout", "two");
    assert.equal(h.chips().length, 2);
    assert.equal(h.grid().dataset.layout, "two");
    assert.equal(h.state.request.length, 1);
    h.settings().click(); h.editor.focus();
    assert.equal(h.key(h.editor,"™",{code:"Digit3",altKey:true}),false);
    assert.equal(h.state.writes.length,0);
    h.settings().click();
    h.choose("count", 3);
    assert.equal(h.state.request[1].params.refresh, true);
    assert.equal(h.state.request[1].params.count, 3);
    await tick();
    assert.equal(h.chips().length, 3);
    h.choose("language", "en"); await tick();
    assert.equal(h.state.request[2].params.language, "en");
  } finally { h.close(); }
});

test("manual mode suppresses lifecycle inference and supports Refresh and Alt+R", async () => {
  const h = harness(undefined, false, {stored:JSON.stringify({trigger:"manual"})});
  try {
    h.toggle().click();
    h.change(undefined,{sending:true});
    h.event({sessionKey:"agent:main:a",state:"delta",runId:"1"});
    h.change(undefined,{sending:false});
    h.event({sessionKey:"agent:main:a",state:"final",runId:"1"});
    await wait(130);
    assert.equal(h.state.request.length,0);
    h.refresh().click(); await tick();
    assert.equal(h.chips().length,2);
    h.settings().click();
    h.choose("count", 3);
    assert.equal(h.state.request.length,1);
    h.settings().click(); h.editor.focus();
    assert.equal(h.key(h.editor,"®",{code:"KeyR",altKey:true}),true);
    await tick();
    assert.deepEqual(h.state.request.map(({params}) => [params.refresh,params.count]),[[true,4],[true,3]]);
    assert.equal(h.state.sends,0);
  } finally { h.close(); }
});

test("switching to manual retires an outstanding auto request and late cards", async () => {
  let finish;
  const h = harness((_method, {refresh}) => refresh ? {ok:true,result} : new Promise(resolve => { finish = resolve; }));
  try {
    h.toggle().click();
    h.settings().click(); h.choose("trigger","manual");
    finish({ok:true,result:four});
    await tick();
    assert.equal(h.chips().length,0);
    h.settings().click();
    h.refresh().click(); await tick();
    assert.equal(h.chips().length,2);
  } finally { h.close(); }
});

test("changes to generation settings discard superseded responses", async () => {
  const requests = [];
  const h = harness((_method, params) => new Promise(resolve => requests.push({ params, resolve })));
  try {
    h.toggle().click();
    h.settings().click(); h.choose("count", 2);
    requests[0].resolve({ok:true,result:four});
    await tick();
    assert.equal(h.chips().length,2);
    h.choose("count",3);
    h.choose("language","en");
    assert.equal(requests[1].params.refresh,true);
    assert.deepEqual([requests[2].params.count,requests[2].params.language],[3,"en"]);
    const suggestions = four.suggestions.map((card,index) => ({...card,prompt:`English suggestion ${index + 1}`}));
    requests[2].resolve({ok:true,result:{locale:"en",ready:true,suggestions}});
    await tick();
    requests[1].resolve({ok:true,result:four});
    await tick();
    assert.deepEqual(h.chips().map(card=>card.textContent),suggestions.slice(0,3).map(card=>card.prompt));
    assert.equal(h.settings().getAttribute("aria-label"),"预测设置");
  } finally { h.close(); }
});

test("confirm guard expires, replace writes immediately, and append preserves the live draft", async t => {
  const h = harness();
  let now = 1;
  t.mock.method(Date, "now", () => now);
  try {
    h.toggle().click(); await tick();
    const prompt = result.suggestions[0].prompt;
    h.edit("Old draft");
    h.chips()[0].click();
    now += 5001;
    h.chips()[0].click();
    assert.deepEqual(h.state.writes,[]);
    h.chips()[0].click();
    assert.deepEqual(h.state.writes,[prompt]);
    h.settings().click(); h.choose("draftPolicy", "replace"); h.settings().click();
    h.edit("Replace me");
    h.chips()[0].click();
    assert.deepEqual(h.state.writes,[prompt,prompt]);
    h.settings().click(); h.choose("draftPolicy", "append"); h.settings().click();
    h.editor.value = "Live text without a props update";
    h.chips()[0].click();
    assert.equal(h.state.writes.at(-1),`Live text without a props update\n${prompt}`);
    h.edit(""); h.chips()[0].click();
    assert.equal(h.state.writes.at(-1),prompt);
    assert.equal(h.state.sends,0);
  } finally { h.close(); }
});

test("manual top-layer settings popover clamps placement and closes on Escape, trigger, and outside click", () => {
  const h = harness(undefined, true, {locale:"en"});
  try {
    const trigger = h.settings(), panel = h.panel();
    const calls = [];
    panel.showPopover = () => calls.push("show");
    panel.hidePopover = () => calls.push("hide");
    trigger.getBoundingClientRect = () => ({top:600,bottom:628,right:1400});
    assert.equal(h.refresh().nextElementSibling, trigger);
    assert.equal(trigger.getAttribute("aria-haspopup"),"dialog");
    assert.equal(trigger.getAttribute("aria-controls"),panel.id);
    assert.equal(trigger.getAttribute("aria-label"),"Prediction settings");
    assert.equal(panel.getAttribute("popover"),"manual");
    assert.equal(panel.getAttribute("role"),"dialog");
    assert.equal(panel.hidden,true);
    trigger.click();
    assert.equal(trigger.getAttribute("aria-expanded"),"true");
    assert.equal(h.dom.window.document.activeElement,panel);
    assert.equal(parseFloat(panel.style.left) + parseFloat(panel.style.width),h.dom.window.innerWidth - 8);
    assert.equal(parseFloat(panel.style.bottom),h.dom.window.innerHeight - 600 + 8);
    h.choose("lines",0);
    assert.equal(panel.hidden,false);
    assert.equal(h.key(panel,"Escape",{isComposing:true}),false);
    assert.equal(h.key(panel,"Escape"),true);
    assert.equal(h.dom.window.document.activeElement,trigger);
    assert.equal(trigger.getAttribute("aria-expanded"),"false");
    trigger.click(); trigger.click();
    assert.equal(panel.hidden,true);
    trigger.click(); h.editor.click();
    assert.equal(panel.hidden,true);
    assert.deepEqual(calls,["show","hide","show","hide","show","hide"]);
    const svg = trigger.querySelector("svg");
    const track = svg.querySelector("path");
    const mask = svg.querySelector("mask");
    assert.equal(track.getAttribute("mask"),`url(#${mask.id})`);
    assert.equal(track.getAttribute("d"),"M3.5 6.75h13M3.5 13.25h13");
    assert.deepEqual([...svg.querySelectorAll("circle")].map(circle=>circle.getAttribute("r")),["2.75","2.75","1.85","1.85"]);
  } finally { h.close(); }
});

test("empty composer cycles, dismisses, and accepts card selection without moving focus or sending", async () => {
  const h = harness(() => ({ok:true,result:four}));
  try {
    h.toggle().click(); await tick();
    h.editor.focus();
    assert.equal(h.key(h.editor,"Tab"),true); assert.equal(h.selected(),0);
    h.key(h.editor,"Tab"); assert.equal(h.selected(),1);
    h.key(h.editor,"ArrowLeft"); assert.equal(h.selected(),0);
    h.key(h.editor,"ArrowLeft"); assert.equal(h.selected(),3);
    assert.equal(h.dom.window.document.activeElement,h.editor);
    assert.equal(h.key(h.editor,"Escape"),true); assert.equal(h.selected(),-1);
    assert.equal(h.key(h.editor,"Escape"),false);
    assert.equal(h.key(h.editor,"ArrowRight"),true);
    assert.equal(h.state.draft,four.suggestions[0].prompt);
    h.edit(""); h.key(h.editor,"ArrowLeft"); h.key(h.editor,"ArrowRight");
    assert.equal(h.state.draft,four.suggestions[3].prompt);
    assert.equal(h.selected(),-1);
    assert.equal(h.state.sends,0);
  } finally { h.close(); }
});

test("keyboard selection leaves typing, IME, modifiers, and settings controls available", async () => {
  const h = harness();
  try {
    h.toggle().click(); await tick();
    h.editor.focus();
    for (const modifiers of [{shiftKey:true},{ctrlKey:true},{metaKey:true},{altKey:true},{isComposing:true},{keyCode:229}]) {
      assert.equal(h.key(h.editor,"Tab",modifiers),false);
    }
    h.editor.value = "Unsaved draft";
    assert.equal(h.key(h.editor,"ArrowRight"),false);
    h.editor.value = "";
    h.key(h.editor,"Tab");
    h.settings().click();
    assert.equal(h.key(h.panel(),"ArrowRight"),false);
    assert.equal(h.key(h.panel(),"Escape"),true);
    assert.equal(h.selected(),0);
    assert.equal(h.dom.window.document.activeElement,h.settings());
    assert.equal(h.state.writes.length,0);
  } finally { h.close(); }
});

test("focused card buttons wrap with arrows, jump with Home and End, and return to the editor on Escape", async () => {
  const h = harness(() => ({ok:true,result:four}));
  try {
    h.toggle().click(); await tick();
    const cards = h.chips(), active = () => h.dom.window.document.activeElement;
    h.edit("Draft already exists");
    cards[0].focus();
    assert.equal(h.key(active(),"ArrowLeft"),true); assert.equal(active(),cards[3]);
    assert.equal(h.key(active(),"ArrowRight"),true); assert.equal(active(),cards[0]);
    assert.equal(h.key(active(),"End"),true); assert.equal(active(),cards[3]);
    assert.equal(h.key(active(),"Home"),true); assert.equal(active(),cards[0]);
    assert.equal(h.key(active(),"Escape"),true); assert.equal(active(),h.editor);
    assert.equal(h.state.writes.length,0);
  } finally { h.close(); }
});
