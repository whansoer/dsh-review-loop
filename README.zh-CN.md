# dsh-review-loop

**给 DeepSeek Harness（DSH）agent 配一个复核模型：按需审阅、周期性检查、轮次结束复核，以及顾问代写任务计划。**

[![CI](https://github.com/whansoer/dsh-review-loop/actions/workflows/test.yml/badge.svg)](https://github.com/whansoer/dsh-review-loop/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/github/license/whansoer/dsh-review-loop.svg?color=4f46e5)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.1--rc.2-4f46e5)](https://github.com/deepseek-ai/deepseek-harness)

> 给 DSH agent 加第二双眼睛。主模型干活，另一个顾问模型在关键节点复核；没问题时保持安静。

<p align=”center”>
  <img src=”docs/social-preview.png” alt=”dsh-review-loop：主模型说完成了，第二个模型再检查一遍。” width=”100%”>
</p>

长任务最常见的失败是：模型说”完成了”，单测也绿了，但用户能看到的按钮根本没出现。`dsh-review-loop` 给 DSH 加一个顾问模型，在关键节点检查工作；没问题时保持安静。

**检索关键词：** DeepSeek Harness、DSH 插件、DSH 顾问、agent 复核、第二意见大模型、代码审阅循环、agent 自检、自主编码 agent、AI 编程助手、多模型复核、任务规划、顾问模型、本地模型复核、agent 护栏。

[快速开始](#快速开始) · [它抓什么](#它抓什么) · [工作方式](#工作方式) · [配置](#配置) · [常见问题](#常见问题) · [English](README.md) · [中文介绍页](https://whansoer.github.io/dsh-review-loop/)

## 状态

- **v0.1.0**，MIT，已在 **DSH 0.2.1-rc.2** 的 Web 界面测试。
- 已验证的路径是**按需工具**（`consult_reviewer`，`review` 与 `plan` 两种模式）以及 **Plugins 页设置界面**（打开、修改、保存）。
- **每 N 步审阅**和**轮次结束审阅**已实现，但属于**实验性功能**——还没有端到端验证过。先在无关紧要的会话里试用，再决定是否依赖。
- 还没有做过 benchmark；下面描述的效果是设计目标，不是实测结论。

## 它抓什么

下面是一段示意对话，不是 benchmark 结果：

> **用户：** 修一下登录按钮，别破坏登录流程。
> **助手：** 已修复。单测全绿。
> **顾问：** 单测通过，但没有验证用户能看到的按钮。先跑一下页面，或补一个 DOM 断言，再宣布完成。

顾问主要看这些反复出现的问题：

- 模型没验证用户可见的结果就宣布完成；
- 反复执行同一个动作，没有进展；
- 偏离用户原话里的约束——否定、数字、边界条件；
- 忽略上一次审阅已经指出的具体问题。

没问题时它只回 `NO_CONCERNS`，保持安静；有问题时只写“现在必须改什么或查什么”。

## 适合谁

- **用 DSH 跑多步编码任务的用户**——尤其是用本地模型做主力、想加一个更强复核模型，或者反复遇到“说完成了但按钮还是没出现”的人。
- **已经在用第二个模型做 review、但想把它接进 agent 循环**的人，用于按需审阅并控制成本。
- **DSH 插件开发者**——需要一个能用参考：工具注册、pre-step 钩子、轮次结束 follow-up、实时配置和 Plugins 页 UI。

不适合：纯聊天用途、期待顾问直接改代码的人（顾问没有工具）、或者无法在部署里配置第二个模型的场景。

## 快速开始

1. **安装插件**

   ```sh
   dsh plugin --profile web add https://github.com/whansoer/dsh-review-loop
   ```

   也可以在 Web 界面的 **插件 → 安装第三方插件** 里粘贴仓库地址。

2. **重启 DSH**。插件会注册 `consult_reviewer`，并添加一个配置页。

3. **选一个顾问**。打开 **插件 → dsh-review-loop**，点击带 `>` 的 **review-loop** 行，再点 **配置**，选择一个你的 DSH profile 里已经配置过的 provider / model。

   第一次使用建议把 **`mode` 设为 `tool`**（只在主模型显式调用 `consult_reviewer` 时审阅）。自动审阅还是实验性的，确认需要后再在 scratch 会话里打开。

要求：DSH 0.2.1-rc.2（已测试）、Node.js >= 22.19。v0.1.0 的设置页只在 Web 界面提供；无头/TUI 环境通过 `cordis.patch.yml` 配置。

## 三个审阅点

| 时机 | 机制 | 抓什么 |
|---|---|---|
| 按需 | `consult_reviewer` 工具（`mode: review`） | 误读约束、未验证的结论、原地打转、考虑换方案 |
| 每 N 步 | `agent/pre-step` 钩子把建议追加到该步消息 | 重复动作、没有进展 |
| 一轮结束 | `session/event` 的 `turn/end` → `agent.followup()` | 交付结果和用户要求不一致 |

建议以插件来源的上下文注入（`source.kind: review-loop`），不会伪装成用户消息。纯对话轮次（没有工具调用）跳过轮次结束审阅：没有可验证的东西，让模型重写回答只会是噪音。

## 规划模式

`consult_reviewer` 还支持 `mode: "plan"`：顾问不审阅，而是写一份可执行的任务计划——目标、每一步的验收方式、风险与注意事项。计划保存到 `.review-loop/plans/plan-<日期>.md`（相对会话工作区，可配置），任务被打断后可以恢复，由主模型负责执行。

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

## 设置页

<p align="center">
  <img src="docs/settings-page.png" alt="DSH 中的 Review Loop 设置页：模式、审阅间隔、顾问 provider/model、预算和规划设置。" width="760">
</p>

设置页修改的就是下面 YAML 里的那行配置：启用开关、模式、审阅间隔、顾问 provider/model（实时读取 DSH 模型目录）、预算和规划设置。保存后由插件实时读取，不需要重启。在 `proactive` 模式下，`consult_reviewer` 仍会注册，但调用会被拒绝；要彻底移除工具，用插件行的开关卸载插件。`enabled: false` 是软开关，行为相同。

## 配置

插件的 [`cordis.patch.yml`](cordis.patch.yml) 是默认值和无头/TUI 部署的配置源。改完重启 DSH。也可以在 profile 的补丁里覆盖这一行：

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

`advisor.provider` / `advisor.model` 必须填你的 DSH profile 里真实存在的 provider 和模型。默认假设官方路由 `deepseek-account` + `deepseek-flash`。顾问只是一次额外的 LLM 调用，不需要和主模型相同——换一个模型正是这个插件的意义。

## 隐私与成本

- 顾问能看到重新渲染后的对话记录（按 `budget.maxInputChars` 裁剪，单块另有上限）。如果顾问是云端模型，这份记录会离开本机；敏感内容请把 `advisor` 指向本地模型。
- 每次顾问调用都会向 DSH 进程工作目录下的 `.review-loop-usage.jsonl` 追加一行 JSON：站点（`tool` / `periodic` / `final` / `plan`）、provider/model、记录长度、provider 报告时的 token 数、结果和耗时。日志不含对话正文；如果你的工作目录是 git 仓库，请把它加入该仓库的 `.gitignore`。
- 计划文件写在 `plan.dir` 下（默认 `.review-loop/plans`）。如果不希望生成的计划被提交，请把 `.review-loop/` 加入项目的 `.gitignore`。
- 自动审阅每 `reviewEverySteps` 步运行一次，并在每轮有工具调用的对话结束后运行；想控制成本可以设 `mode: tool` 或调大 `reviewEverySteps`。

## 常见问题

**为什么不直接把主模型换强一点？**
不同模型看同一段对话，会抓住不同的问题。这个插件是第二意见，不是替代主模型；它只在审阅点被调用，顾问也可以是便宜或本地模型。

**顾问会改代码或调用工具吗？**
不会。顾问没有工具，也被告知自己不是执行者。它只返回建议或计划；执行仍然由主模型完成。

**什么数据会离开本机？**
裁剪后的对话记录会发给 `advisor` 配置的 provider/model。如果顾问是云端模型，记录会离开本机；敏感工作请指向本地路由。插件自身不发起网络请求。

**可以用本地顾问吗？**
可以。把 `advisor.provider` / `advisor.model` 指向你的 DSH profile 里配置好的本地路由即可。本地主模型 + 本地顾问，内容不出本机。

**自动审阅已经能用了吗？**
已实现，但在 v0.1.0 属于实验性功能。建议先用 `mode: tool`，再在 scratch 会话里试自动审阅，确认可靠后再长期使用。

**成本大概多少？**
每次审阅是一次额外的 LLM 调用。用 `mode: tool`、调大 `reviewEverySteps`、调小 `maxInputChars` / `maxAdviceChars` 来限制；用量日志会在 provider 报告时记录 token 数。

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

CI 会在 Node 22 和 Node 24 上运行测试。代码结构：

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

## 参与贡献

欢迎提 issue 和 PR。如果你试用了插件，一个有用的 issue 可以包含：

- DSH 版本和界面（Web / TUI / headless）；
- 主模型 / provider 和顾问模型 / provider；
- `mode` 与相关配置；
- 顾问抓到了什么——或者你预期它能抓到、但实际漏掉的问题。

如果它帮你少了一次“假完成”，点个 Star 能让更多 DSH 用户看到它。

## 许可证

[MIT](LICENSE)。这是非官方社区插件，与 DeepSeek 官方无关。
