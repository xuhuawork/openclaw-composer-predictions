import { defineControlUiPlugin } from "openclaw/plugin-sdk/control-ui";
import "./control-ui.css";

const id = "openclaw-composer-predictions";
const viewId = "composer-predictions";
const copy = {
  en: {
    title: "Composer predictions", on: "Composer predictions: on", off: "Enable predictions: up to six visible messages go to your agent's configured provider; may cost tokens. Drafts are excluded.",
    loading: "Generating predictions…", waiting: "Suggestions appear after the reply.",
    failed: "Prediction unavailable. Check the gateway model or try again.", again: "New suggestions",
    refresh: "Regenerate predictions", edit: "Click to fill. Edit before sending.",
    guard: "Draft is not empty. Choose the same suggestion again within 5 seconds to replace it.",
  },
  "zh-CN": {
    title: "输入预测", on: "输入预测：已开启", off: "开启预测：最近最多 6 条可见消息会发给代理配置的模型服务，可能产生费用。不发送草稿。",
    loading: "正在生成预测…", waiting: "回复结束后显示建议",
    failed: "暂时无法生成预测，请检查网关模型或重试。", again: "换一组",
    refresh: "重新生成预测", edit: "点击填入输入框，可编辑后再发送。",
    guard: "草稿已有内容。请在 5 秒内再次选择同一条建议以替换草稿。",
  },
};
const el = (tag, text) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  return node;
};
function icon(kind, enabled) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  const refresh = kind === "refresh";
  for (const [k,v] of Object.entries({width:refresh ? 14 : 20, height:refresh ? 14 : 20, viewBox:refresh ? "0 0 20 20" : "0 0 24 24", "aria-hidden":"true", focusable:"false"})) svg.setAttribute(k,v);
  const paths = refresh ? ["M15.6 7.6A6 6 0 1 0 16 11M15.7 3.8v4.4h-4.4"] :
    ["M3.25 5.3h7.7M7.1 5.3v16M3.25 21.3h7.7","M17.5 2.4Q18 5.45 21.15 5.95Q18 6.45 17.5 9.5Q17 6.45 13.85 5.95Q17 5.45 17.5 2.4Z"];
  paths.forEach((d,i)=>{
    const p = document.createElementNS(svg.namespaceURI,"path");
    for(const [k,v] of Object.entries({d,fill:i === 1 && enabled ? "currentColor" : "none",stroke:"currentColor","stroke-width":i === 1 ? ".9" : "1.6","stroke-linecap":"round","stroke-linejoin":"round"})) p.setAttribute(k,v);
    svg.append(p);
  });
  return svg;
}
const button = (attr) => { const n = el("button"); n.type = "button"; n.setAttribute(attr,""); return n; };
const editorFocused = (node) => node instanceof Element && !!node.closest('textarea,input,[contenteditable="true"],[role="textbox"]');
const keyHint = () => /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent) ? "⌥" : "Alt+";

export function mountPredictions(container, initial, settings) {
  let ctx = initial, disposed = false, generation = 0, pending = null;
  let choices = [], loading = false, error = false, waiting = false, phase = "", run = null;
  let locale = /^zh/i.test(initial.host.locale) ? "zh-CN" : "en";
  const wrapper = el("div"); wrapper.className = "occp-mount";
  const native = el("div"); native.className = "occp-native-composer";
  const strip = el("div"); strip.dataset.composerPredictions = "";
  const bar = el("div"); bar.className = "occp-bar";
  const toggle = button("data-prediction-toggle");
  const refresh = button("data-prediction-refresh");
  const chips = el("div"); chips.className = "occp-chips";
  const status = el("div"); status.className = "occp-status"; status.setAttribute("role","status");
  const guard = el("div"); guard.className = "occp-guard"; guard.setAttribute("role","status");
  let guardTimer, historyTimer;
  let draftRevision = 0;
  function currentEditor() {
    const editors = native.querySelectorAll('textarea:not([hidden]),[contenteditable="true"][role="textbox"]');
    return editors.length === 1 ? editors[0] : null;
  }
  function draftChanged() {
    draftRevision++; pending = null; markGuard("");
  }
  native.addEventListener("input", draftChanged, true);
  let renderedChoices, renderedLocale, phaseTimer;
  const doc = container.ownerDocument;
  bar.append(toggle,status,refresh);
  strip.append(bar,chips,guard);
  wrapper.append(native,strip);
  container.append(wrapper);
  const disposeNative = ctx.mountDefault(native);
  // The supported replacement mounts the real editor. OpenClaw 2026.12.1 has
  // no bottom-row slot: place only our own node into its single writer surface.
  // Do not move or replace any host nodes, and leave other panes untouched.
  function placeStrip() {
    const surfaces = native.querySelectorAll(".agent-chat__input");
    const parent = surfaces.length === 1 ? surfaces[0] : wrapper;
    const integrated = parent !== wrapper;
    if (strip.parentElement !== parent) parent.append(strip);
    if (strip.hasAttribute("data-occp-integrated") !== integrated) {
      strip.toggleAttribute("data-occp-integrated", integrated);
    }
  }
  const Observer = doc.defaultView?.MutationObserver;
  const nativeObserver = Observer ? new Observer(placeStrip) : null;
  nativeObserver?.observe(native, { childList: true, subtree: true });
  placeStrip();
  function writable() {
    return !disposed && !ctx.signal.aborted && ctx.presented && ctx.host.connection.connected &&
      ctx.host.connection.canWrite && !!ctx.props.sessionKey && !!ctx.props.agentId;
  }
  function markGuard(text) {
    guard.textContent = text;
    guard.hidden = !text;
    clearTimeout(guardTimer);
    if (text) guardTimer = setTimeout(() => {pending = null; guard.hidden = true;},5000);
  }
  function fill(candidate) {
    if (!writable() || !settings.enabled || loading || run || ctx.props.sending || !choices.includes(candidate)) return;
    // Replacement props are a snapshot; the mounted native editor owns the live
    // draft. Read only this mount, never another pane. Fail closed on an unknown
    // editor shape. All writes still use the public setDraft contract.
    const editor = currentEditor();
    if (!editor) return;
    const draft = typeof editor.value === "string" ? editor.value : editor.textContent ?? "";
    const now = Date.now();
    if (draft.trim() && draft.trim() !== candidate.prompt &&
        (!pending || pending.candidate !== candidate || pending.draft !== draft || pending.revision !== draftRevision || pending.until <= now)) {
      pending = { candidate, draft, revision:draftRevision, until: now + 5000 };
      markGuard(copy[locale].guard);
      return;
    }
    pending = null;
    markGuard("");
    // Native draft API only. Do not call send, dispatch a submit, or synthesize Enter.
    ctx.props.setDraft(candidate.prompt);
  }
  function chip(candidate, index) {
    const group = el("span"); group.className = "occp-chip-group";
    const b = button("data-prediction-chip");
    const display = (candidate.prompt || candidate.label || "").replace(/\s+/g, " ").trim();
    const labelSpan = el("span", display); labelSpan.className = "occp-chip-text";
    b.append(labelSpan);
    b.style.setProperty("--prediction-delay", index*28+"ms");
    b.setAttribute("aria-description",candidate.prompt);
    const tip = el("span"); tip.className = "occp-tooltip"; tip.setAttribute("aria-hidden","true");
    const meta = el("small",keyHint()+(index+1)+" · "+copy[locale].edit);
    tip.append(el("span",candidate.prompt),meta);
    const syncOverflow = () => {
      const over = labelSpan.scrollHeight > labelSpan.clientHeight + 1 || labelSpan.scrollWidth > labelSpan.clientWidth + 1;
      group.dataset.overflow = over ? "true" : "false";
    };
    b.addEventListener("mouseenter", syncOverflow);
    b.addEventListener("focus", syncOverflow);
    b.onclick = () => fill(candidate);
    group.append(b,tip);
    return group;
  }
  function render() {
    if (disposed) return;
    const c = copy[locale], enabled = settings.enabled;
    strip.hidden = !ctx.presented || !ctx.host.connection.canWrite;
    toggle.setAttribute("role","switch"); toggle.setAttribute("aria-checked",String(enabled));
    toggle.setAttribute("aria-label",c.title); toggle.title = enabled ? c.on : c.off;
    toggle.disabled = !writable();
    toggle.replaceChildren(icon("toggle",enabled));
    strip.dataset.swap = phase || (loading && choices.length ? "hold" : "");
    status.textContent = enabled ? (loading && !choices.length ? c.loading : error ? c.failed : waiting ? c.waiting : "") : "";
    status.hidden = !status.textContent;
    if (renderedChoices !== choices || renderedLocale !== locale) {
      chips.replaceChildren(...choices.map(chip));
      renderedChoices = choices; renderedLocale = locale;
    }
    chips.dataset.count = String(choices.length);
    for (const b of chips.querySelectorAll("button")) b.disabled = loading || !writable() || !!run || ctx.props.sending;
    chips.hidden = !enabled || !choices.length;
    refresh.hidden = !enabled || !writable();
    refresh.setAttribute("aria-label",c.refresh); refresh.title = c.refresh+" ("+keyHint()+"R)";
    refresh.setAttribute("aria-disabled",String(loading || !!run || ctx.props.sending));
    refresh.replaceChildren(icon("refresh"),doc.createTextNode(c.again));
  }
  function reset() {
    generation++; choices = []; loading = error = waiting = false; phase = ""; pending = null;
    clearTimeout(phaseTimer); clearTimeout(historyTimer);
    markGuard("");
  }
  async function generate(refreshRequested = false) {
    if (!writable() || !settings.enabled || ctx.props.sending || run || (refreshRequested && loading)) return;
    const request = ++generation;
    const { sessionKey, agentId } = ctx.props;
    const current = () => request === generation && writable() && settings.enabled &&
      sessionKey === ctx.props.sessionKey && agentId === ctx.props.agentId && !run;
    clearTimeout(phaseTimer); markGuard(""); pending = null;
    loading = true; error = waiting = false; phase = ""; render();
    try {
      const response = await ctx.host.request("openclaw-composer-predictions.prepare", {sessionKey, agentId, refresh:refreshRequested});
      if (!response?.ok) throw Error(response?.error || "Prediction unavailable.");
      const result = response.result;
      if (!current()) return;
      locale = result.locale === "zh-CN" ? "zh-CN" : "en";
      waiting = !result.ready;
      if (choices.length && doc.defaultView?.matchMedia?.("(prefers-reduced-motion: no-preference)").matches) {
        phase = "out"; render();
        await new Promise(resolve => setTimeout(resolve,60));
        if (!current()) return;
        phase = "in";
        phaseTimer = setTimeout(() => { if (current()) {phase = "";render();} },90);
      }
      choices = result.suggestions;
    } catch {
      if (current()) error = true;
    } finally {
      if (current()) { loading = false; render(); }
    }
  }
  toggle.onclick = () => settings.set(!settings.enabled);
  refresh.onclick = () => { if (refresh.getAttribute("aria-disabled") === "false") void generate(true); };
  const onSettings = settings.subscribe(() => {
    reset(); run = null; render();
    if (settings.enabled) void generate();
  });
  const normalize = (key) => ctx.host.sessions.normalizeKey(key);
  const stopChat = ctx.host.onEvent("chat", event => {
    if (!writable() || typeof event?.sessionKey !== "string" ||
        normalize(event.sessionKey) !== normalize(ctx.props.sessionKey)) return;
    if (event.state === "delta" || event.state === "queued" || event.state === "running") {
      if (run !== (event.runId ?? true)) { reset(); run = event.runId ?? true; render(); }
      return;
    }
    if (!["final","error","aborted"].includes(event.state)) return;
    if (run && run !== true && event.runId && run !== event.runId) return;
    reset(); run = null; render();
    // Final is emitted by the host, then history can settle. Do not infer on a streaming delta.
    if (event.state === "final" && !event.yielded) historyTimer = setTimeout(() => void generate(),100);
  });
  function onKey(e) {
    if (e.defaultPrevented || e.isComposing || e.repeat || !e.altKey || e.ctrlKey || e.metaKey ||
        e.shiftKey || !writable() || !settings.enabled || loading || run || ctx.props.sending) return;
    const focused = doc.activeElement;
    // Don't steal shortcuts from other panels, menus or other composers.
    if (!wrapper.contains(focused) || (!editorFocused(focused) && !strip.contains(focused))) return;
    if (focused.closest('[aria-expanded="true"],[role="menu"],[role="listbox"]')) return;
    if (e.code === "KeyR") { e.preventDefault(); void generate(true); return; }
    const i = /^Digit([1-4])$/.exec(e.code);
    const candidate = i && choices[Number(i[1])-1];
    if (candidate) { e.preventDefault(); fill(candidate); }
  }
  wrapper.addEventListener("keydown",onKey);
  let wasConnected = ctx.host.connection.connected;
  const stopHost = ctx.host.subscribe(() => {
    const connected = ctx.host.connection.connected;
    if (connected !== wasConnected) {
      wasConnected = connected; reset(); run = null; render();
      if (connected) void generate();
    }
  });
  function update(next) {
    const changed = next.props.sessionKey !== ctx.props.sessionKey ||
      next.props.agentId !== ctx.props.agentId || next.presented !== ctx.presented;
    const started = next.props.sending && !ctx.props.sending;
    const finished = !next.props.sending && ctx.props.sending;
    if (next.props.draft !== ctx.props.draft) draftChanged();
    ctx = next;
    if (changed) settings.set(false);
    if (changed || started) { reset(); run = null; }
    if (changed || finished) {
      clearTimeout(historyTimer);
      if (!run) historyTimer = setTimeout(() => void generate(),100);
    }
    render();
  }
  function dispose() {
    if (disposed) return;
    reset(); disposed = true;
    native.removeEventListener("input",draftChanged,true);
    nativeObserver?.disconnect(); onSettings(); stopChat(); stopHost(); disposeNative?.();
    wrapper.removeEventListener("keydown",onKey); wrapper.remove();
  }
  ctx.signal.addEventListener("abort",dispose,{once:true});
  render(); void generate();
  return { update, dispose };
}

function createSettings(host) {
  let enabled = false;
  const listeners = new Set();
  // Deliberately ephemeral: reloads and new composer mounts start disabled.
  return {
    get enabled() { return enabled; },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    set(next) {
      enabled = next;
      for(const listener of listeners) listener();
    },
  };
}

export default defineControlUiPlugin({
  id,
  activate(host) {
    return host.ui.registerReplacement({
      surface:"composer", id:viewId, label:"Composer Predictions",
      mount(container, context) { return mountPredictions(container,context,createSettings(host)); },
    });
  },
});
