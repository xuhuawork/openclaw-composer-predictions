# OpenClaw Composer Predictions（独立中文说明）

> 主文档 [`README.md`](README.md) 现已采用**同页中英双语**排版。本文件提供纯中文精简阅读版，与三端姐妹插件文档体例保持一致。

[![GitHub Stars](https://img.shields.io/github/stars/xuhuawork/openclaw-composer-predictions?style=social)](https://github.com/xuhuawork/openclaw-composer-predictions) [![OpenClaw 2026.12.1](https://img.shields.io/badge/OpenClaw-2026.12.1%20原生界面-e14b3c)](https://github.com/xuhuawork/openclaw-composer-predictions) [![Hermes 姐妹插件](https://img.shields.io/badge/Hermes%20Desktop-官方目录-16a34a)](https://github.com/xuhuawork/hermes-composer-predictions) [![DeepSeek 姐妹插件](https://img.shields.io/badge/DeepSeek%20Harness-原生姐妹插件-4d6bfe)](https://github.com/xuhuawork/dsh-composer-predictions) [![反馈与建议](https://img.shields.io/badge/反馈与建议-GitHub%20Issues-2563eb)](https://github.com/xuhuawork/openclaw-composer-predictions/issues)

![OpenClaw Composer Predictions 亮色中文界面预览（直出两行完整提示词卡片）](./docs/screenshots/composer-predictions-light.png)

<details>
<summary>查看暗色主题界面截图</summary>

![OpenClaw Composer Predictions 暗色界面预览](./docs/screenshots/composer-predictions.png)

</details>

## 三端姐妹插件矩阵

| 平台 | 仓库 | 当前版本 | 收录与适配状态 |
| :--- | :--- | :--- | :--- |
| **Hermes Desktop** | [`xuhuawork/hermes-composer-predictions`](https://github.com/xuhuawork/hermes-composer-predictions) | `v0.3.1` | Hermes 官方插件目录 · Awesome Hermes（EN & ZH） |
| **DeepSeek Harness (DSH)** | [`xuhuawork/dsh-composer-predictions`](https://github.com/xuhuawork/dsh-composer-predictions) | `v0.2.3` | Awesome DSH Plugin · DSH Hub 已验证 · dsh.so 低风险 |
| **OpenClaw（`2026.12.1`）**（本仓） | [`xuhuawork/openclaw-composer-predictions`](https://github.com/xuhuawork/openclaw-composer-predictions) | `v0.1.5` | ClawHub 代码插件 · 原生 Control UI 替换插件 · 33/33 测试 |

## v0.1.5 更新亮点

- **内置预测设置弹窗：** 支持直接在输入框栏切换建议数量（`2 / 3 / 4`）、卡片布局（`自动 / 单列 / 双列`）、显示行数（`1 / 2 / 全文`）、触发方式（`自动 / 手动`）、草稿写入策略（`确认 / 替换 / 追加`）、输出语言（`自动 / 中文 / EN`）与快捷键提示开关。
- **全键盘卡片漫游：** 空草稿状态支持 `Tab / ← / → / Esc` 轮换与采用建议，卡片聚焦支持方向键与 `Home / End`，与 `Option/Alt + 1~4` / `Option/Alt + R` 协同且不干扰输入法。
- **ClawHub 规范发布准备：** 对齐 `@xuhuawork/openclaw-composer-predictions` 包名、`assets/icon.png` 目录图标与 `productivity` 分类，`33/33` 项测试全部通过。

## 兼容性与权限边界

- 仅支持 **OpenClaw `2026.12.1`**、网关只有一个代理的配置。多代理配置在推理前拒绝，不申请代理、模型或认证覆盖权限；使用该代理默认配置的模型，不保证跟随聊天会话的临时模型切换。模型须由网关管理员自行配置并授权（可用 `llm.allowedCompletionModels` 限定），无内置 API 密钥或模型地址。
- 通过公开 `registerGatewayMethod` 注册 `openclaw-composer-predictions.prepare`，要求 `operator.write` 和现有会话的 `sessionAccess`；声明 `contracts.gatewayMethodDispatch: ["authenticated-request"]`，用 `dispatchGatewayMethod("chat.history", ...)` 保留原始客户端、会话与作用域检查；使用官方推荐 `api.runtime.llm.complete` 完成无工具文本补全（Codex runtime 走全新 `isolated-agent-runtime` 且不回退到其他传输）。不启动聊天回合，也不写入对话。

## 快速安装

先备份目标网关配置，再通过 OpenClaw `2026.12.1` CLI 从 ClawHub 安装：

```sh
openclaw plugins install @xuhuawork/openclaw-composer-predictions
```

或从本地 Release 归档安装：

```sh
openclaw plugins install ./releases/openclaw-composer-predictions-0.1.5.tgz --force --accept-capabilities
```

> 本地安装的两个标志分别确认已审阅本地包来源/替换旧包，以及声明的能力；它们不会把插件标记为官方可信插件。

重启目标网关后，在 Control UI **「设置 → 插件 → 高级 → 自定义界面 → 消息编辑器」** 选择 **Composer Predictions**，返回聊天页点击 **`I✦`** 输入预测开关即可。

## 核心工程保证

- **默认关闭、按实例隔离：** 开关仅保存在当前编辑器实例内，刷新、离开或切换会话后需重新主动开启。
- **只填草稿不抢发 + 5 秒防误覆盖锁：** 实时检查本插件挂载的唯一原生编辑器 DOM（未知结构安全拒绝填入），写入只用官方 `setDraft`，绝不调用 `send`。已有不同草稿时 5 秒内再次选择同一建议才替换，任何手动编辑立即重置确认。
- **快捷键：** `Option + 1~4`（Windows/Linux 为 `Alt + 1~4`）选择建议，`Option/Alt + R` 刷新。断线、生成中、发送中自动禁用选择。
- **0B 主会话缓存损耗：** 最多读取最近 6 条用户/助手可见文本（总长最多 `12,000` UTF-16 单位），工具内容、思考内容与本地草稿不参与请求；缓存按连接 / 代理 / 会话世代 / 可见内容隔离。

## 开发与验收

Node.js 版本按宿主 `2026.12.1` 要求（`>=22.19.0`），安装依赖后运行 `npm run build`（官方 `openclaw plugins build`）、`npm run validate` 及 `npm test`（`33/33` 通过）。本机验收详情另见 [docs/验收报告-v0.1.3.md](./docs/验收报告-v0.1.3.md)。

---

## 社区与致谢

- 感谢 [LINUX DO](https://linux.do) 开发者社区的开源交流、试用与改进反馈。

⭐ 如果 **OpenClaw Composer Predictions** 让你的 Control UI 工作流更顺手，欢迎在 [GitHub](https://github.com/xuhuawork/openclaw-composer-predictions) 点一颗 Star 支持！

## 许可证

MIT。
