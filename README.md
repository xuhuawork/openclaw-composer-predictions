# OpenClaw Composer Predictions v0.1.4

OpenClaw 2026.12.1 原生 Control UI 输入框预测插件。建议只填入草稿，发送仍由用户操作。

## 兼容性与权限

仅支持 OpenClaw 2026.12.1、网关只有一个代理的配置。多代理配置在推理前拒绝，不申请代理、模型或认证覆盖权限。使用该代理默认配置的模型，不保证跟随聊天会话的临时模型切换。模型须由网关管理员自行配置并授权。无内置 API 密钥或模型地址。

v0.1.3 通过公开 registerGatewayMethod 注册 `openclaw-composer-predictions.prepare`，要求 operator.write 和现有会话的 sessionAccess。声明 `contracts.gatewayMethodDispatch: ["authenticated-request"]`，用 `dispatchGatewayMethod("chat.history", ...)` 保留原始客户端、会话与作用域检查。用官方推荐 `api.runtime.llm.complete` 完成无工具文本补全；不再调用受官方插件信任限制的 `api.runtime.gateway.request` / `subagent.complete`。不启动聊天回合，也不写入对话。

参考官方发布包：
- docs/plugins/manifest/capabilities.md 第 131 行：认证转发保留原客户端权限，不制造 synthetic caller。
- docs/plugins/sdk-runtime/gateway-and-nodes.md 第 110–146 行：认证请求与公开转发。
- docs/plugins/sdk-runtime/models.md 第 185–348、381–386 行：宿主管理 llm.complete 与模型/代理覆盖限制。

## 安装

先备份目标网关配置，再使用目标版本 CLI：

```sh
openclaw plugins install ./releases/openclaw-composer-predictions-0.1.4.tgz --force --accept-capabilities
```

这两个标志分别确认已审阅本地包来源/替换旧包，以及声明的能力；它们不把插件标记为官方可信插件。重启目标网关后，在 Control UI「设置 → 插件 → 高级 → 自定义界面 → 消息编辑器」选择 Composer Predictions。返回聊天应用，点击输入预测开关。默认不开启；最近最多 6 条用户/助手可见文本送给网关配置模型（总长最多 12000 UTF-16 单位）。工具内容、思考内容与草稿不参与请求。

点击建议只调用原生 setDraft。已有不同草稿时，5 秒内再次点击同一建议才替换；手动编辑后重新确认。Option+1–4（Windows/Linux Alt+1–4）选择，Option+R 刷新。断线、生成中和发送中禁用选择。缓存按连接/代理/会话世代/可见内容隔离。

## 开发与验收

Node 版本按宿主 2026.12.1 要求。`npm install` 后执行 `npm run build`（官方 plugins build）及 `npm test`。本包不包含本地验收模型、网关凭据、用户配置或测试会话。

本机验收另见工作目录中的「v0.1.3-验收报告.md」。本地固定响应模型只能证明真实网关与 UI 链路，不能证明外部真实模型的建议质量或认证可用性。

## v0.1.3 行为和数据边界

开关只保存在当前编辑器实例内，默认关闭，刷新、离开或切换会话后需重新主动开启；不读取旧版本的全局启用记录。草稿从本插件挂载的唯一原生编辑器实时读取，仅用于本地防覆盖，绝不发送给后端。任何输入变化都清除确认，找不到唯一编辑器时拒绝填入。写入仍只使用官方 `setDraft`，从不调用 `send`。

原网关的主模型配置为 Codex runtime 时，使用 `api.runtime.llm.complete` 的 `isolated-agent-runtime`，新建无工具上下文且不回退到其他传输。直接供应商（例如隔离验收的 loopback 假模型）由宿主准备模型和认证。插件不设置模型、认证或代理覆盖，不读密钥，不引入额外供应商。管理员可用 `llm.allowedCompletionModels` 限定宿主默认模型。

界面替换使用 2026.12.1 的公开 mountDefault/setDraft 接口。该版本 replacement props 的草稿快照可能滞后，因此保护逻辑检查自己挂载的编辑器 DOM；未知编辑器结构会安全拒绝填入。此兼容适配只验收 2026.12.1。
