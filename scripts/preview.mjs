import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
const m=JSON.parse(readFileSync("openclaw.plugin.json","utf8"));
const module=readFileSync(m.controlUi.entry).toString("base64");
const style=m.controlUi.styles.map(f=>readFileSync(f,"utf8")).join("\n");
const html=`<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>OpenClaw Composer Predictions · UI preview</title>
<style>
  :root{color-scheme:dark;--bg:#111318;--panel:#191c23;--text:#eceef2;--muted:#abb1bd;--accent:#5299ff;--edge:#353943}
  @media(prefers-color-scheme:light){:root{color-scheme:light;--bg:#f7f8fb;--panel:#fff;--text:#20242c;--muted:#626a76;--accent:#1a5fb4;--edge:#d7dbe3}}
  *{box-sizing:border-box} body{margin:0;background:var(--bg);color:var(--text);font:14px/1.55 system-ui,sans-serif;padding:30px 16px}
  main{max-width:700px;margin:0 auto} h1{font-size:23px;margin:4px 0 0}.caption{color:var(--muted);font-size:12px}
  .reply{margin:40px 0 16px;border:1px solid var(--edge);padding:16px;border-radius:12px;background:var(--panel)}
  .composer{border:1px solid var(--edge);border-radius:14px;padding:10px;background:var(--panel);display:grid;gap:8px}
  textarea{display:block;resize:vertical;min-height:72px;border:0;border-radius:6px;background:transparent;color:inherit;font:inherit;width:100%;padding:8px}
  .composer button{justify-self:end;padding:5px 12px;border-radius:7px;background:var(--accent);color:#fff;border:0}
  #sent{white-space:pre-wrap;color:var(--muted)}
  ${style}
</style>
<main>
  <p class="caption">交互预览 / UI FIXTURE · 本地模拟数据 · 不连接网关或模型</p>
  <h1>OpenClaw Composer Predictions</h1>
  <aside class="reply">已整理三场分镜。第三场有两版节奏方案，镜头表可以导出。下一步想核对哪个部分？</aside>
  <div id="app"></div><p id="sent" aria-live="polite"></p>
</main>
<script type="module">
import plugin from "data:text/javascript;base64,${module}";
const ctl=new AbortController();
const fixture=[
 {id:"1",label:"先验证结果",prompt:"请逐项核对导出的镜头表，特别是镜头编号和人物动作。",kind:"verify"},
 {id:"2",label:"细化第三场",prompt:"把第三场细化成三个镜头，并补充景别和机位。",kind:"refine"},
 {id:"3",label:"对比两个版本",prompt:"比较两个版本的剪辑节奏，指出各自更适合的叙事目标。",kind:"ask"},
 {id:"4",label:"输出镜头表",prompt:"把确认的内容整理成可编辑的镜头表。",kind:"action"}
];
let replacement, view, draft="", sent=0, variant=0;
const editor=document.createElement("textarea");editor.placeholder="在这里写草稿";editor.setAttribute("aria-label","Draft message");
editor.oninput=()=>{draft=editor.value;view.update(context());};
const submit=document.createElement("button");submit.type="button";submit.textContent="发送（仅预览）";
submit.onclick=()=>{if(draft){document.querySelector("#sent").textContent="仅预览：已手动发送第 "+ (++sent)+" 条。";}};
const host={pluginId:plugin.id,signal:ctl.signal,locale:"zh-CN",connection:{connected:true,canWrite:true},sessions:{normalizeKey:k=>k},
  recoveryStorage:{getItem:()=>"yes",setItem(){}},
  ui:{registerReplacement:r=>{replacement=r;return ()=>{};}},
  onEvent:()=>()=>{},subscribe:()=>()=>{},
  async request(_method,{payload}){
    if(payload.refresh){await new Promise(r=>setTimeout(r,550)); variant++;}
    return {ok:true,result:{locale:"zh-CN",ready:true,suggestions:variant%2 ? [...fixture.slice(1),fixture[0]] : fixture}};
  }
};
function context(){return {
  host,signal:ctl.signal,presented:true,
  mountDefault(container){const form=document.createElement("div");form.className="composer agent-chat__input";form.append(editor,submit);container.append(form);return ()=>form.remove();},
  props:{sessionKey:"agent:main:fixture",agentId:"main",sending:false,draft,
    setDraft(next){draft=next;editor.value=next;view.update(context());},
    send(){throw Error("The plugin must not call send");}}
};}
plugin.activate(host);view=replacement.mount(document.querySelector("#app"),context());
</script>`;
mkdirSync("preview",{recursive:true});writeFileSync("preview/OpenClaw-UI-preview.html",html);
