# dsh-review-loop

> 给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）加一个“顾问”：主模型干活，另一个模型在关键节点复核。

**一个模型动手，另一个模型把关**——按需咨询、每 N 步检查一次、每轮改动完成后复核。

[English](README.md) · [中文介绍页](docs/index.html)

## 状态

- **v0.1.0**，MIT 协议。
- 按需工具（`consult_reviewer`，`review` / `plan` 两种模式）是已验证的路径。
- 每 N 步审阅和轮次结束审阅已经实现，但属于**实验性功能**：作者本机还没有端到端验证过。建议先在不重要的会话里试用，再决定是否依赖。
- 带有**设置页**：在 Web 界面打开 **Plugins → dsh-review-loop → review-loop → Configure**。设置页已在 DSH 0.2.1-rc.2 Web 上端到端验证（打开、修改、保存）。无头/TUI 环境仍用 YAML（见[配置](#配置)）。
- 还没有做过 benchmark；下面的效果描述是设计目标，不是实测结论。

## 它解决什么问题

长任务反复翻车，通常逃不出这几种模式：

- 模型没验证就宣布完成（“单测全绿”，但按钮根本没出现）；
- 反复执行同一个动作，没有进展；
- 偏离用户原话里的约束，尤其是否定、数字、边界条件；
- 把候选答案当成既定事实，不再核对。

第二个模型用“没被上下文带偏”的眼睛看一遍，能抓住这些问题。关键是：**在正确的时机问，并且控制成本**。

## 它提供什么

插件在主模型周围放了三个审阅点：

| 时机 | 机制 | 抓什么 |
|---|---|---|
| 按需 | `consult_reviewer` 工具（`mode: review`） | 误读约束、未验证的结论、原地打转、考虑换方案 |
| 每 N 步 | `agent/pre-step` 钩子把建议追加到该步消息 | 重复动作、没有进展 |
| 一轮结束 | `session/event` 的 `turn/end` → `agent.followup()` | 交付结果和用户要求不一致 |

顾问认为没问题时只回 `NO_CONCERNS`（静默通过）；有问题时给出可执行的具体建议。建议以**插件来源**的上下文注入（`source.kind: review-loop`），不会伪装成用户消息。

纯对话轮次（没有工具调用）不会触发轮次结束审阅：没有可验证的东西，让模型“重写一遍回答”只会是噪音。

### 规划模式

`consult_reviewer` 还支持 `mode: "plan"`：顾问不审阅，而是写一份可执行的任务计划——目标、每一步的验收方式、风险与注意事项。计划默认保存到 `.review-loop/plans/plan-<日期>.md`（相对会话工作区，可配置），任务被打断后可以恢复，由主模型负责执行。

工具说明里内置了三级路由规则：

| 级别 | 什么任务 | 怎么做 |
|---|---|---|
| L0 | 提问、查资料、单个文件的小改动、闲聊 | 不叫顾问 |
| L1 | 有明确思路的中等任务 | 调 `mode: review` |
| L2 | 涉及 2 个以上文件、有明确验收标准、之前翻过车、步骤互相依赖 | 先快速侦察，再调 `mode: plan` |

计划允许中途降级、升级或偏离；偏离要在下一次审阅时说明，方便顾问对比计划与实际进度。

## 工作方式

1. 顾问拿到的是一份重新渲染的对话记录（`<user>`、`<assistant>`、`<prev_model_think>`、`<tool_call>`、`<tool_result>`），外加一个钉住最近用户原话的 `<current_task>`。长对话按“头 + 尾”裁剪并留下明确的省略标记；单条过大的工具结果会被截断。
2. 顾问**没有工具**，也会被告知自己不是执行者：它不能继续任务、不能写最终答案。
3. 回复 `NO_CONCERNS` 时不注入；其余回复会包一层说明后作为插件来源的上下文注入。

## 安装

```sh
# 从本地目录安装
dsh plugin --profile web add /path/to/dsh-review-loop

# 或直接从 GitHub 安装
dsh plugin --profile web add https://github.com/whansoer/dsh-review-loop
```

安装后重启 DSH。插件会注册 `consult_reviewer` 工具，并在 Plugins 页提供配置页。

也可以在 Web 界面的 **Plugins → Install a third-party plugin** 里粘贴仓库地址安装。如果 `dsh` 不在 PATH 里，用你当前 DSH 安装自带的 CLI，或者直接用 Web 界面的安装入口。

## 配置

**Web 界面**：打开 **Plugins**，选择 **dsh-review-loop**，进入 **review-loop** 行的 **Configure** 页面。可以修改启用开关、审阅模式、每 N 步间隔、顾问 provider/model、预算和规划设置。保存后由插件实时读取，无需重启。

**YAML**：插件的 [`cordis.patch.yml`](cordis.patch.yml) 是无头/TUI 部署与默认值的配置源。改完重启 DSH。也可以在 profile 的补丁里覆盖这一行：

```yaml
- id: review-loop
  name: dsh-review-loop
  config:
    enabled: true
    mode: both            # tool | proactive | both
    reviewEverySteps: 10  # proactive：每 N 个模型步骤审阅一次
    advisor:
      provider: deepseek-account   # 必须是你的 DSH profile 里已配置的 provider
      model: deepseek-flash
    plan:
      enabled: true
      dir: .review-loop/plans      # 相对会话工作区
      maxPlanChars: 8000
    budget:
      maxInputChars: 60000
      maxAdviceChars: 6000
      timeoutMs: 300000
```

> Loader 对 `config` 是**整块替换**，不是深合并。把这一行复制进自己的 profile 补丁时，需要把需要的字段全部写全。

`mode` 控制启用哪些审阅点：

| 值 | 行为 |
|---|---|
| `tool` | 只有模型显式调用 `consult_reviewer` 时（最省）；自动钩子空转 |
| `proactive` | 只自动审阅；`consult_reviewer` 在此模式下拒绝调用 |
| `both` | 工具 + 自动审阅 |

插件只注册一次工具和运行时钩子，之后每次操作都实时读取配置，所以设置页里改模式和预算会立即生效，不需要重新加载。`proactive` 模式下工具仍处于注册状态，被调用时返回“已禁用”；要彻底移除工具，用插件行的开关卸载插件。`enabled: false` 是软开关，行为相同。

`advisor.provider` / `advisor.model` 必须填你的 DSH profile 里真实存在的 provider 和模型。默认假设官方路由 `deepseek-account` + `deepseek-flash`。顾问只是一次额外的 LLM 调用，不需要和主模型相同——换一个模型正是这个插件的意义。

## 隐私与成本

- 顾问能看到重新渲染后的对话记录（按 `budget.maxInputChars` 裁剪，单块另有上限）。如果顾问是云端模型，这份记录会离开本机；敏感内容请把 `advisor` 指向本地模型。
- 每次顾问调用都会向 DSH 进程工作目录下的 `.review-loop-usage.jsonl` 追加一行 JSON：站点（`tool` / `periodic` / `final` / `plan`）、provider/model、记录长度、provider 报告时的 token 数、结果和耗时。日志不含对话正文；如果你的工作目录是 git 仓库，请把它加入该仓库的 `.gitignore`。
- 计划文件写在 `plan.dir` 下（默认 `.review-loop/plans`）。如果不希望生成的计划被提交，请把 `.review-loop/` 加入项目的 `.gitignore`。
- 自动审阅每 `reviewEverySteps` 步运行一次，并在每轮有工具调用的对话结束后运行；想控制成本可以设 `mode: tool` 或调大 `reviewEverySteps`。

## 已知限制

- **DSH 没有“发送前拦截”**。轮次结束审阅是在回答写完之后运行的；发现问题会发起一个后续轮次，要求模型给出修正后的回答。用户可能先看到原回答，再看到更正。
- **自动审阅在 v0.1.0 属于实验性功能**（见[状态](#状态)）。
- 顾问只看文本；图片块在记录里只是 `[image]`。
- 周期性审阅注入的建议会以插件来源的用户消息出现在会话里。想在界面上隐藏它需要客户端插件（尚未实现）。
- 裁剪可能让顾问漏看早期证据。提示词要求它不要因为“没看到”就断定“没做”，但仍有可能误判。
- 设置页在 v0.1.0 只支持 Web 界面；无头/TUI profile 通过 `cordis.patch.yml` 配置。

## 开发

要求：Node.js >= 22.19。测试使用 Node 内置测试运行器，不需要 DSH 运行时：

```sh
npm test
```

代码结构：

| 文件 | 职责 |
|---|---|
| `lib/index.js` | 插件接线：配置 schema、`consult_reviewer` 工具、pre-step 与 turn-end 钩子、用量日志 |
| `lib/config.js` | 实时解析 Schemastery volatile 字段 |
| `lib/client.js` | 浏览器设置页（`plugins.row.config` 插槽，通过 `configForms` 写入） |
| `lib/prompts.js` | 工具说明、审阅/规划系统提示词、注入文案 |
| `lib/transcript.js` | 会话记录渲染、裁剪、`lastUserKind` |
| `lib/protocol.js` | `NO_CONCERNS` 解析、计划提取/截断、消息构造 |
| `lib/plan-file.js` | 计划文件写入（只用 fs/path，便于单测） |
| `tests/` | 配置解析、会话记录渲染与计划处理的单元测试 |

## 许可证

[MIT](LICENSE)
