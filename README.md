# OpenClaw Composer Predictions · 输入预测插件

**Native Control UI next-step prompt prediction plugin for OpenClaw `2026.12.1` — part of the Composer Predictions sister suite.**  
**OpenClaw `2026.12.1` 原生 Control UI 输入框预测插件——与 Hermes 官方目录插件、DeepSeek Harness 插件一脉相承的三端姐妹套件成员。**

[**v0.1.5 Release**](https://github.com/xuhuawork/openclaw-composer-predictions/releases/tag/v0.1.5) · [**Local Verification Report**](./docs/验收报告-v0.1.3.md) · [**⭐ Star on GitHub**](https://github.com/xuhuawork/openclaw-composer-predictions) · [**English ↓**](#english) · [**简体中文 ↓**](#简体中文)

[![GitHub Stars](https://img.shields.io/github/stars/xuhuawork/openclaw-composer-predictions?style=social)](https://github.com/xuhuawork/openclaw-composer-predictions) [![OpenClaw 2026.12.1](https://img.shields.io/badge/OpenClaw-2026.12.1%20Native%20UI-e14b3c)](https://github.com/xuhuawork/openclaw-composer-predictions) [![Hermes Sister Plugin](https://img.shields.io/badge/Hermes%20Desktop-Official%20Catalog-16a34a)](https://github.com/xuhuawork/hermes-composer-predictions) [![DeepSeek Harness Sister Plugin](https://img.shields.io/badge/DeepSeek%20Harness-Sister%20Plugin-4d6bfe)](https://github.com/xuhuawork/dsh-composer-predictions) [![Feedback & Issues](https://img.shields.io/badge/Feedback-GitHub%20Issues-2563eb)](https://github.com/xuhuawork/openclaw-composer-predictions/issues)

![OpenClaw Composer Predictions inside Control UI (Dark theme · 2-line full-prompt cards)](./docs/screenshots/composer-predictions.png)

> **Direct 2-line full-prompt cards · Prediction settings popover · Tab/Arrow/Esc keyboard flow · Editable draft only (never auto-sends) · 5s overwrite lock · 0B prompt-cache drift · Ephemeral opt-in · 33/33 tests**  
> **直出两行完整提示词卡片 · 内置预测设置弹窗 · Tab/方向键/Esc 键盘漫游 · 仅填可编辑草稿（绝不自动发送）· 5 秒防误覆盖锁 · 0B 主会话缓存污染 · 默认关闭按需开启 · 33/33 测试通过**

<details>
<summary>Light theme / Chinese UI preview · 亮色 / 中文界面高清预览</summary>

![OpenClaw Composer Predictions inside Control UI (Light theme / 中文)](./docs/screenshots/composer-predictions-light.png)

</details>

### Composer Predictions Sister Suite · 三端姐妹插件矩阵

| Platform · 平台 | Repository · 仓库 | Version | Status · 收录与适配状态 |
| :--- | :--- | :--- | :--- |
| **Hermes Desktop** | [`xuhuawork/hermes-composer-predictions`](https://github.com/xuhuawork/hermes-composer-predictions) | `v0.3.1` | Official Hermes Plugin Catalog · Awesome Hermes (EN & ZH) |
| **DeepSeek Harness (DSH)** | [`xuhuawork/dsh-composer-predictions`](https://github.com/xuhuawork/dsh-composer-predictions) | `v0.2.3` | Awesome DSH Plugin · DSH Hub Verified · dsh.so Low Risk |
| **OpenClaw (`2026.12.1`)** *(this repo)* | [`xuhuawork/openclaw-composer-predictions`](https://github.com/xuhuawork/openclaw-composer-predictions) | `v0.1.5` | ClawHub Code Plugin · Native Control UI Replacement · 33/33 Tests |

---

<a id="english"></a>

## English

### What's new in v0.1.5

- **Prediction Settings Popover:** Configure suggestion count (`2 / 3 / 4`), layout (`Auto / 1-col / 2-col`), card line clamp (`1 / 2 / Full`), trigger mode (`Auto / Manual`), draft write policy (`Confirm / Replace / Append`), output language (`Auto / 中文 / EN`), and shortcut badge visibility directly from the composer bar.
- **Full Keyboard Card Navigation:** Cycle and accept predictions with `Tab`, `← / →`, `Home / End`, and `Esc` directly from an empty composer or focused cards without disrupting IME composition or auto-sending, alongside `Option/Alt + 1..4` and `Option/Alt + R`.
- **ClawHub Packaging & Branding:** Scoped package `@xuhuawork/openclaw-composer-predictions`, portable `assets/icon.png` catalog artwork, `productivity` manifest category, and `33/33` unit & Control UI tests passing.

### Quick Install

Back up your target gateway configuration first, then install via the OpenClaw `2026.12.1` CLI from ClawHub:

```sh
openclaw plugins install @xuhuawork/openclaw-composer-predictions
```

Or install from a local release tarball after reviewing the package source:

```sh
openclaw plugins install ./releases/openclaw-composer-predictions-0.1.5.tgz --force --accept-capabilities
```

> **Flag transparency:** Local archive installs with `--force --accept-capabilities` confirm that you have reviewed the local package source/replacement and its declared capabilities; they do **not** mark the plugin as an officially trusted plugin.

After restarting the gateway:
1. Open Control UI → **Settings → Plugins → Advanced → Custom UI → Message Composer** and select **Composer Predictions**.
2. Return to the chat view and click the **`I✦`** prediction switch (**opt-in by default**).

### Core Guarantees & Security Boundaries

- **Draft-only, never auto-sends + 5s overwrite guard:** Clicking a card or pressing `Option + 1..4` (Windows/Linux `Alt + 1..4`) calls only the native `setDraft` contract—never `send`. When a different non-empty draft exists in the mounted native editor, the first selection warns without overwriting; a second selection of the same card within 5 seconds replaces it. Any manual edit resets confirmation immediately. Press `Option/Alt + R` to refresh.
- **0-byte main-session prompt-cache drift:** Reads at most the **latest 6 nonempty visible `user`/`assistant` messages** (`12,000` UTF-16 code units max). Tool output, hidden reasoning, system prompts, and local drafts are never sent. No chat turn is started and no history is mutated.
- **Ephemeral opt-in & fail-closed DOM protection:** The toggle lives strictly inside the current composer instance and defaults to **OFF** on reload, navigation, or session switch (does not read legacy global enable state). Because `2026.12.1` replacement props may lag behind live typing, overwrite protection inspects only the single native editor mounted by this plugin—never another pane—and fails closed if the editor structure is unknown or ambiguous.
- **Single-agent compatibility & least-privilege gateway dispatch:**
  - Supports **OpenClaw `2026.12.1`** with a **single-agent gateway** only. Multi-agent configurations fail closed before inference—the plugin never requests agent, model, or authentication overrides, and ships no built-in API keys or model URLs.
  - Uses the agent's default configured model (does not guarantee following temporary per-chat model overrides; admins can constrain models via `llm.allowedCompletionModels`).
  - Registers `openclaw-composer-predictions.prepare` via public `registerGatewayMethod` (requiring `operator.write` and existing session `sessionAccess`), declares `contracts.gatewayMethodDispatch: ["authenticated-request"]`, forwards `chat.history` via `dispatchGatewayMethod` preserving original caller/session/scope checks, and runs tool-free text completion via the officially recommended `api.runtime.llm.complete` (using fresh `isolated-agent-runtime` when the gateway uses Codex runtime, with no fallback to untrusted transports).
  - Selection is disabled while disconnected, generating, or sending; turn caches are isolated by connection, agent, session generation, and visible content.

> Reference official release docs:
> - `docs/plugins/manifest/capabilities.md` (L131): authenticated dispatch preserves original client permissions without creating a synthetic caller.
> - `docs/plugins/sdk-runtime/gateway-and-nodes.md` (L110–146): authenticated requests and public dispatch.
> - `docs/plugins/sdk-runtime/models.md` (L185–348, L381–386): host-managed `llm.complete` and model/agent override limits.

### Architecture

| Layer | File | Responsibility |
|---|---|---|
| Pure Core | [`src/core.js`](./src/core.js) | Visible turn extraction (`<=6` msgs, `<=12,000` UTF-16 units), user-prose language lock, prompt builder, JSON parser |
| Gateway Method | [`src/index.js`](./src/index.js) | Authenticated `openclaw-composer-predictions.prepare` RPC, single-agent gate, `api.runtime.llm.complete`, scoped LRU cache |
| Control UI Replacement | [`src/control-ui.js`](./src/control-ui.js), [`src/control-ui.css`](./src/control-ui.css) | Native `mountDefault` wrapper, `I✦` ephemeral toggle, 2-line full-prompt card grid, live DOM 5s overwrite guard, `⌥1–4` / `⌥R` |
| Plugin Manifest | [`openclaw.plugin.json`](./openclaw.plugin.json) | `replacement` UI capability, `conversationAccess: ["read"]`, `tools: []`, `gatewayMethodDispatch: ["authenticated-request"]` |

---

<a id="简体中文"></a>

## 简体中文

### v0.1.5 更新亮点

- **内置预测设置弹窗：** 直接在输入框工具条中按需切换建议数量（`2 / 3 / 4`）、卡片布局（`自动 / 单列 / 双列`）、显示行数（`1 / 2 / 全文`）、触发方式（`自动 / 手动`）、草稿写入策略（`确认 / 替换 / 追加`）、输出语言（`自动 / 中文 / EN`）与快捷键徽标显隐。
- **全键盘卡片漫游：** 空草稿状态下支持 `Tab / ← / → / Esc` 轮换、确认与取消候选，聚焦卡片支持方向键与 `Home / End`，全程不干扰输入法组合键，与 `Option/Alt + 1~4` / `Option/Alt + R` 协同工作。
- **ClawHub 规范打包与 33 项测试：** 补齐 `@xuhuawork/openclaw-composer-predictions` 作用域包名、`assets/icon.png` 目录图标与 `productivity` 分类声明，全量 `33/33` 单元与 Control UI 测试通过。

### 兼容性与权限边界

- 仅支持 **OpenClaw `2026.12.1`**、网关**只有一个代理**的配置。多代理配置在推理前安全拒绝，不申请代理、模型或认证覆盖权限。使用该代理默认配置的模型，不保证跟随聊天会话的临时模型切换；管理员可用 `llm.allowedCompletionModels` 限定宿主默认模型。无内置 API 密钥或模型地址。
- 通过公开 `registerGatewayMethod` 注册 `openclaw-composer-predictions.prepare`，要求 `operator.write` 和现有会话的 `sessionAccess`；声明 `contracts.gatewayMethodDispatch: ["authenticated-request"]`，用 `dispatchGatewayMethod("chat.history", ...)` 保留原始客户端、会话与作用域检查；使用官方推荐 `api.runtime.llm.complete` 完成无工具文本补全（原网关主模型为 Codex runtime 时走全新 `isolated-agent-runtime` 且不回退到其他传输），不再调用受信任限制的 `api.runtime.gateway.request` / `subagent.complete`。不启动聊天回合，也不写入对话。

### 快速安装与使用

先备份目标网关配置，再通过 OpenClaw `2026.12.1` CLI 从 ClawHub 安装：

```sh
openclaw plugins install @xuhuawork/openclaw-composer-predictions
```

或审阅源码后从本地 Release 归档安装：

```sh
openclaw plugins install ./releases/openclaw-composer-predictions-0.1.5.tgz --force --accept-capabilities
```

> 本地安装的两个标志分别确认已审阅本地包来源/替换旧包以及声明的能力，**不会**把插件标记为官方可信插件。

重启目标网关后，在 Control UI **「设置 → 插件 → 高级 → 自定义界面 → 消息编辑器」** 选择 **Composer Predictions**，返回聊天页点击左侧 **`I✦`** 输入预测开关即可使用：

- **默认关闭、按实例隔离**：开关只保存在当前编辑器实例内，刷新、离开或切换会话后自动重置为关闭，不读取旧版本全局启用记录。
- **0B 缓存损耗**：最多读取最近 6 条用户/助手可见文本（总长最多 `12,000` UTF-16 单位），工具内容、思考内容与本地草稿绝不参与请求。
- **只填草稿 + 5 秒防误覆盖锁**：点击或按 `Option+1~4`（Windows/Linux 为 `Alt+1~4`）只调用原生 `setDraft`，绝不调用 `send`；草稿实时读取本插件挂载的唯一原生编辑器 DOM（未知或歧义结构安全拒绝填入），已有不同草稿时须在 5 秒内再次选择同一建议才替换，任何手动编辑立即重置确认。按 `Option/Alt + R` 刷新。断线、生成中和发送中自动禁用选择，缓存按连接 / 代理 / 会话世代 / 可见内容隔离。

---

## Local Development & Verification · 本地开发与验收

Node.js 版本按宿主 `2026.12.1` 要求（`>=22.19.0`）：

```sh
npm install
npm run build   # official `openclaw plugins build`
npm run validate
npm test        # 33/33 unit & Control UI tests passing
```

> 本包不包含本地验收模型、网关凭据、用户配置或测试会话。本机真网关验收记录另见 [docs/验收报告-v0.1.3.md](./docs/验收报告-v0.1.3.md)（本地固定响应模型只能证明真实网关与 UI 链路，不能证明外部真实模型的建议质量或认证可用性）。

---

## Community & Acknowledgments · 社区与致谢

- Thanks to the [LINUX DO](https://linux.do) developer community for open-source discussion, testing, and feedback.
- 感谢 [LINUX DO](https://linux.do) 开发者社区的开源交流、试用与改进反馈。

⭐ If **OpenClaw Composer Predictions** keeps your Control UI workflow flowing smoothly, a star on [GitHub](https://github.com/xuhuawork/openclaw-composer-predictions) is warmly appreciated!  
⭐ 如果这个小插件让你的 OpenClaw 对话更顺手，欢迎在 [GitHub](https://github.com/xuhuawork/openclaw-composer-predictions) 点一颗 Star 支持！

## License · 许可证

MIT.
