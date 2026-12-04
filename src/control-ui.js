import { defineControlUiPlugin } from "openclaw/plugin-sdk/control-ui";
import { normalizeSettings, SETTINGS_OPTIONS } from "./core.js";
import "./control-ui.css";

const id = "openclaw-composer-predictions";
const viewId = "composer-predictions";
const settingsKey = `${id}.settings`;
let nextPanelId = 0;
const copy = {
  en: {
    title: "Composer predictions", on: "Composer predictions: on", off: "Enable predictions: up to six visible messages go to your agent's configured provider; may cost tokens. Drafts are excluded.",
    loading: "Generating predictions…", waiting: "Suggestions appear after the reply.",
    failed: "Prediction unavailable. Check the gateway model or try again.", again: "New suggestions",
    refresh: "Regenerate predictions", edit: "Click to fill. Edit before sending.",
    guard: "Draft is not empty. Choose the same suggestion again within 5 seconds to replace it.",
    manual: "Generate suggestions after a reply.", settings: "Prediction settings", shortcutHints: "Shortcut hints",
    settingsRows: {
      count: ["Count", "2", "3", "4"], layout: ["Layout", "Auto", "1-col", "2-col"],
      lines: ["Lines", "1", "2", "Full"], trigger: ["Trigger", "Auto", "Manual"],
      draftPolicy: ["Draft", "Confirm", "Replace", "Append"], language: ["Language", "Auto", "中文", "EN"],
    },
  },
  "zh-CN": {
    title: "输入预测", on: "输入预测：已开启", off: "开启预测：最近最多 6 条可见消息会发给代理配置的模型服务，可能产生费用。不发送草稿。",
    loading: "正在生成预测…", waiting: "回复结束后显示建议",
    failed: "暂时无法生成预测，请检查网关模型或重试。", again: "换一组",
    refresh: "重新生成预测", edit: "点击填入输入框，可编辑后再发送。",
    guard: "草稿已有内容。请在 5 秒内再次选择同一条建议以替换草稿。",
    manual: "回复结束后可手动生成建议", settings: "预测设置", shortcutHints: "快捷键提示",
    settingsRows: {
      count: ["数量", "2", "3", "4"], layout: ["布局", "自动", "单列", "双列"],
      lines: ["行数", "1", "2", "全文"], trigger: ["触发", "自动", "手动"],
      draftPolicy: ["草稿", "确认", "替换", "追加"], language: ["语言", "自动", "中文", "EN"],
    },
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
const composing = (event) => event.isComposing || event.keyCode === 229;
const editorText = (editor) => typeof editor.value === "string" ? editor.value : editor.textContent ?? "";

function settingsIcon(maskId) {
  const node = (tag, attrs) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) svg.setAttribute(key, value);
    return svg;
  };
  const svg = node("svg", {
    width:14, height:14, viewBox:"0 0 20 20", fill:"none", stroke:"currentColor",
    "stroke-width":1.5, "stroke-linecap":"round", "aria-hidden":"true", focusable:"false",
  });
  const defs = node("defs", {});
  const mask = node("mask", {id:maskId, maskUnits:"userSpaceOnUse", x:0, y:0, width:20, height:20});
  mask.append(node("rect",{width:20, height:20, fill:"white", stroke:"none"}));
  defs.append(mask);
  svg.append(defs, node("path", {d:"M3.5 6.75h13M3.5 13.25h13", mask:`url(#${maskId})`}));
  for (const [track, cx, cy] of [["top",12.5,6.75], ["bottom",7.5,13.25]]) {
    const knob = {cx, cy, "data-prediction-knob":track};
    mask.append(node("circle", {...knob, r:2.75, fill:"black", stroke:"none"}));
    svg.append(node("circle", {...knob, r:1.85}));
  }
  return svg;
}

function createSettingsPopover(doc, settings) {
  const view = doc.defaultView;
  const trigger = button("data-prediction-settings");
  const panel = el("div");
  panel.id = `occp-settings-${++nextPanelId}`;
  panel.setAttribute("data-prediction-settings-panel", "");
  panel.setAttribute("popover", "manual");
  panel.setAttribute("role", "dialog");
  panel.tabIndex = -1;
  panel.hidden = true;
  trigger.setAttribute("aria-controls", panel.id);
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.append(settingsIcon(`${panel.id}-tracks`));

  const rows = Object.entries(SETTINGS_OPTIONS).map(([key, options]) => {
    const row = el("div");
    row.dataset.predictionSettingRow = key;
    const label = el("span");
    const segments = el("div");
    segments.setAttribute("role", "group");
    segments.setAttribute("data-prediction-segments", "");
    const controls = options.map(value => {
      const control = button("data-prediction-setting-value");
      control.dataset.predictionSettingValue = value;
      control.onclick = () => settings.update(key, value);
      return control;
    });
    segments.append(...controls);
    row.append(label, segments);
    panel.append(row);
    return { key, options, label, segments, controls };
  });
  const hint = el("label");
  hint.dataset.predictionSettingRow = "showShortcutBadges";
  const hintText = el("span");
  const checkbox = el("input");
  checkbox.type = "checkbox";
  checkbox.setAttribute("role", "switch");
  checkbox.onchange = () => settings.update("showShortcutBadges", checkbox.checked);
  hint.append(hintText, checkbox);
  panel.append(hint);

  function position() {
    const { top, bottom, right } = trigger.getBoundingClientRect();
    const { innerWidth, innerHeight } = view;
    const width = Math.max(0, Math.min(280, innerWidth - 16));
    const above = Math.min(top, innerHeight) - 16;
    const below = innerHeight - Math.max(0, bottom) - 16;
    const placeAbove = above >= 88 || above >= below;
    panel.style.width = width + "px";
    panel.style.left = Math.max(8, Math.min(right - width, innerWidth - width - 8)) + "px";
    panel.style.top = placeAbove ? "auto" : Math.max(8, bottom + 8) + "px";
    panel.style.bottom = placeAbove ? Math.max(8, innerHeight - top + 8) + "px" : "auto";
    panel.style.maxHeight = Math.max(0, placeAbove ? above : below) + "px";
  }
  function outside(event) {
    const path = event.composedPath();
    if (!path.includes(panel) && !path.includes(trigger)) close();
  }
  function escape(event) {
    if (event.key !== "Escape" || composing(event) || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
  }
  function close(restoreFocus = false) {
    if (panel.hidden) return;
    panel.hidePopover?.();
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    doc.removeEventListener("click", outside, true);
    doc.removeEventListener("keydown", escape, true);
    doc.removeEventListener("scroll", position, true);
    view.removeEventListener("resize", position);
    if (restoreFocus) trigger.focus();
  }
  trigger.onclick = () => {
    if (!panel.hidden) { close(true); return; }
    panel.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    position();
    panel.showPopover?.();
    panel.focus();
    doc.addEventListener("click", outside, true);
    doc.addEventListener("keydown", escape, true);
    doc.addEventListener("scroll", position, true);
    view.addEventListener("resize", position);
  };
  function render(c, writable) {
    if (!writable) close();
    trigger.disabled = !writable;
    trigger.title = c.settings;
    trigger.setAttribute("aria-label", c.settings);
    panel.setAttribute("aria-label", c.settings);
    for (const { key, options, label, segments, controls } of rows) {
      const [name, ...labels] = c.settingsRows[key];
      label.textContent = name;
      segments.setAttribute("aria-label", name);
      controls.forEach((control, index) => {
        control.textContent = labels[index];
        control.setAttribute("aria-pressed", String(settings.preferences[key] === options[index]));
      });
    }
    hintText.textContent = c.shortcutHints;
    checkbox.checked = settings.preferences.showShortcutBadges;
  }
  return { trigger, panel, close, render, get open() { return !panel.hidden; } };
}

export function mountPredictions(container, initial, settings) {
  let ctx = initial, disposed = false, generation = 0, pending = null;
  let choices = [], loading = false, error = false, waiting = false, phase = "", run = null;
  let selectedIndex = -1, loadingManually = false;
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
  function draftChanged(event) {
    if (event && strip.contains(event.target)) return;
    draftRevision++; pending = null; markGuard("");
    selectCard(-1);
  }
  native.addEventListener("input", draftChanged, true);
  let renderedChoices, renderedLocale, phaseTimer;
  const doc = container.ownerDocument;
  const popover = createSettingsPopover(doc, settings);
  bar.append(toggle,status,refresh,popover.trigger);
  strip.append(bar,chips,guard,popover.panel);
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
    if (strip.parentElement !== parent) {
      popover.close();
      parent.append(strip);
    }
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
    const draft = editorText(editor);
    const { draftPolicy } = settings.preferences;
    const now = Date.now();
    if (draftPolicy === "confirm" && draft.trim() && draft.trim() !== candidate.prompt &&
        (!pending || pending.candidate !== candidate || pending.draft !== draft || pending.revision !== draftRevision || pending.until <= now)) {
      pending = { candidate, draft, revision:draftRevision, until: now + 5000 };
      markGuard(copy[locale].guard);
      return;
    }
    pending = null;
    markGuard("");
    selectCard(-1);
    // Native draft API only. Do not call send, dispatch a submit, or synthesize Enter.
    const next = draftPolicy === "append" && draft.trim() ? `${draft}\n${candidate.prompt}` : candidate.prompt;
    ctx.props.setDraft(next);
  }
  function selectCard(index) {
    selectedIndex = index;
    for (const [i, card] of [...chips.querySelectorAll("[data-prediction-chip]")].entries()) {
      card.toggleAttribute("data-prediction-selected", i === index);
    }
  }
  function chip(candidate, index) {
    const group = el("span"); group.className = "occp-chip-group";
    const b = button("data-prediction-chip");
    const display = (candidate.prompt || candidate.label || "").replace(/\s+/g, " ").trim();
    const labelSpan = el("span", display); labelSpan.className = "occp-chip-text";
    const shortcut = keyHint()+(index+1);
    const badge = el("kbd");
    badge.dataset.predictionBadge = shortcut;
    badge.setAttribute("aria-hidden", "true");
    b.append(labelSpan,badge);
    b.style.setProperty("--prediction-delay", index*28+"ms");
    b.setAttribute("aria-description",candidate.prompt);
    const tip = el("span"); tip.className = "occp-tooltip"; tip.setAttribute("aria-hidden","true");
    const meta = el("small");
    const hint = el("span", shortcut+" · "); hint.className = "occp-shortcut";
    meta.append(hint, doc.createTextNode(copy[locale].edit));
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
    const { layout, lines, showShortcutBadges, trigger } = settings.preferences;
    strip.hidden = !ctx.presented || !ctx.host.connection.canWrite;
    toggle.setAttribute("role","switch"); toggle.setAttribute("aria-checked",String(enabled));
    toggle.setAttribute("aria-label",c.title); toggle.title = enabled ? c.on : c.off;
    toggle.disabled = !writable();
    toggle.replaceChildren(icon("toggle",enabled));
    strip.dataset.swap = phase || (loading && choices.length ? "hold" : "");
    status.textContent = enabled ? (loading && !choices.length ? c.loading : error ? c.failed : waiting ? c.waiting :
      trigger === "manual" && !choices.length && !run && !ctx.props.sending ? c.manual : "") : "";
    status.hidden = !status.textContent;
    if (renderedChoices !== choices || renderedLocale !== locale) {
      chips.replaceChildren(...choices.map(chip));
      renderedChoices = choices; renderedLocale = locale;
    }
    chips.dataset.count = String(choices.length);
    chips.dataset.layout = layout;
    chips.dataset.lines = lines;
    chips.dataset.shortcutBadges = showShortcutBadges;
    for (const b of chips.querySelectorAll("button")) b.disabled = loading || !writable() || !!run || ctx.props.sending;
    chips.hidden = !enabled || !choices.length;
    refresh.hidden = !enabled || !writable();
    refresh.setAttribute("aria-label",c.refresh); refresh.title = c.refresh+" ("+keyHint()+"R)";
    refresh.setAttribute("aria-disabled",String(loading || !!run || ctx.props.sending));
    refresh.replaceChildren(icon("refresh"),doc.createTextNode(c.again));
    popover.render(copy[/^zh/i.test(ctx.host.locale) ? "zh-CN" : "en"], writable());
  }
  function invalidate() {
    generation++; loading = loadingManually = error = waiting = false; phase = ""; pending = null;
    clearTimeout(phaseTimer); clearTimeout(historyTimer);
    markGuard("");
    selectCard(-1);
  }
  function reset() {
    invalidate();
    choices = [];
  }
  async function generate({ manual = false, refresh = manual } = {}) {
    const { count, language, trigger } = settings.preferences;
    if (!writable() || !settings.enabled || ctx.props.sending || run || loading ||
        (!manual && trigger === "manual")) return;
    const request = ++generation;
    const { sessionKey, agentId } = ctx.props;
    const current = () => request === generation && writable() && settings.enabled &&
      sessionKey === ctx.props.sessionKey && agentId === ctx.props.agentId && !run;
    clearTimeout(phaseTimer); markGuard(""); pending = null;
    selectCard(-1);
    loading = true; loadingManually = manual; error = waiting = false; phase = ""; render();
    try {
      const response = await ctx.host.request("openclaw-composer-predictions.prepare", {sessionKey, agentId, refresh, count, language});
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
      choices = result.suggestions.slice(0, settings.preferences.count);
    } catch {
      if (current()) error = true;
    } finally {
      if (current()) { loading = loadingManually = false; render(); }
    }
  }
  toggle.onclick = () => settings.set(!settings.enabled);
  refresh.onclick = () => { if (refresh.getAttribute("aria-disabled") === "false") void generate({ manual:true }); };
  const onSettings = settings.subscribe(previous => {
    if (!previous) {
      reset(); render();
      if (settings.enabled) void generate();
      return;
    }
    const { count, language, draftPolicy, trigger } = settings.preferences;
    const raised = count > previous.count;
    const changedLanguage = language !== previous.language;
    const changedTrigger = trigger !== previous.trigger;
    if (raised || changedLanguage || (changedTrigger && trigger === "manual" && !loadingManually)) invalidate();
    if (changedLanguage) choices = [];
    if (count < previous.count && choices.length > count) {
      choices = choices.slice(0, count);
      selectCard(-1);
    }
    if (draftPolicy !== previous.draftPolicy) {
      pending = null; markGuard("");
    }
    render();
    if (raised || changedLanguage || changedTrigger) void generate({ refresh:raised });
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
    if (e.defaultPrevented || composing(e) || e.repeat || e.ctrlKey || e.metaKey || e.shiftKey ||
        popover.open || !writable() || !settings.enabled || loading || run || ctx.props.sending) return;
    const focused = doc.activeElement;
    // Don't steal shortcuts from other panels, menus or other composers.
    if (!wrapper.contains(focused) || (!editorFocused(focused) && !strip.contains(focused))) return;
    if (focused.closest('[aria-expanded="true"],[role="menu"],[role="listbox"]')) return;
    if (e.altKey) {
      if (e.code === "KeyR") { e.preventDefault(); void generate({ manual:true }); return; }
      const i = /^Digit([1-4])$/.exec(e.code);
      const candidate = i && choices[Number(i[1])-1];
      if (candidate) { e.preventDefault(); fill(candidate); }
      return;
    }
    const key = e.key || e.code;
    const cards = [...chips.querySelectorAll("[data-prediction-chip]:enabled")];
    const index = cards.indexOf(focused);
    const editor = currentEditor();
    if (index >= 0) {
      switch (key) {
        case "ArrowLeft": cards[(index + cards.length - 1) % cards.length].focus(); break;
        case "ArrowRight": cards[(index + 1) % cards.length].focus(); break;
        case "Home": cards[0].focus(); break;
        case "End": cards.at(-1).focus(); break;
        case "Escape": selectCard(-1); editor?.focus(); break;
        default: return;
      }
    } else {
      if (!choices.length || focused !== editor || editorText(editor).trim()) return;
      switch (key) {
        case "Tab": selectCard((selectedIndex + 1) % choices.length); break;
        case "ArrowLeft": selectCard(selectedIndex < 0 ? choices.length - 1 : (selectedIndex + choices.length - 1) % choices.length); break;
        case "ArrowRight": fill(choices[Math.max(0, selectedIndex)]); break;
        case "Escape":
          if (selectedIndex < 0) return;
          selectCard(-1);
          break;
        default: return;
      }
    }
    e.preventDefault();
    e.stopPropagation();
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
    if (changed) { popover.close(); settings.set(false); }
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
    popover.close();
    native.removeEventListener("input",draftChanged,true);
    nativeObserver?.disconnect(); onSettings(); stopChat(); stopHost(); disposeNative?.();
    wrapper.removeEventListener("keydown",onKey); wrapper.remove();
  }
  ctx.signal.addEventListener("abort",dispose,{once:true});
  render(); void generate();
  return { update, dispose };
}

function createSettings(view) {
  let enabled = false;
  const listeners = new Set();
  let preferences;
  try {
    preferences = normalizeSettings(JSON.parse(view.localStorage.getItem(settingsKey)));
  } catch {
    preferences = normalizeSettings();
  }
  // Deliberately ephemeral: reloads and new composer mounts start disabled.
  return {
    get enabled() { return enabled; },
    get preferences() { return preferences; },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    set(next) {
      if (enabled === next) return;
      enabled = next;
      for(const listener of listeners) listener();
    },
    update(key, value) {
      const previous = preferences;
      const next = normalizeSettings({ ...previous, [key]:value });
      if (next[key] === previous[key]) return;
      preferences = next;
      try { view.localStorage.setItem(settingsKey, JSON.stringify(preferences)); } catch { /* Keep settings for this mount. */ }
      for (const listener of listeners) listener(previous);
    },
  };
}

export default defineControlUiPlugin({
  id,
  activate(host) {
    return host.ui.registerReplacement({
      surface:"composer", id:viewId, label:"Composer Predictions",
      mount(container, context) { return mountPredictions(container,context,createSettings(container.ownerDocument.defaultView)); },
    });
  },
});
