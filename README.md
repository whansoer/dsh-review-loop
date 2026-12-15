# dsh-review-loop

> An advisor review loop for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH).

**One model does the work. A second model checks it at the moments that matter** — on demand, every N steps, and after a turn that changed something.

English | [简体中文](README.zh-CN.md) · [中文介绍页](docs/index.html)

## Status

- **v0.1.0**, MIT.
- The on-demand tool (`consult_reviewer`, both `review` and `plan` modes) is the tested path.
- The periodic review and the end-of-turn review are implemented but **experimental**: they have not been verified end to end in the author's environment. Try them on a scratch session before relying on them.
- A **settings page** is included: open **Plugins → dsh-review-loop → review-loop → Configure** in the web UI. It has been exercised end to end against DSH 0.2.1-rc.2 Web (open, edit, save). YAML remains available for headless/TUI setups (see [Configure](#configure)).
- No benchmark has been run: the quality claims here are design goals, not measured results.

## Why

Long agentic tasks tend to fail in a few recognizable ways:

- the model declares a fix done without checking it ("tests are green", but the button never appeared);
- it repeats an action without making progress;
- it drifts from a constraint in the user's own words, often a negation, a number, or a boundary condition.

A second model with fresh eyes catches these — if it is asked at the right moments and at a controlled cost.

## What it does

The plugin puts a reviewer model around the working model at three points:

| Point | Mechanism | What it catches |
|---|---|---|
| On demand | `consult_reviewer` tool (`mode: review`) | misread constraints, unverified claims, stuck loops, approach changes |
| Every N steps | `agent/pre-step` hook appends advice to the step's messages | repeated actions without progress |
| After a turn | `session/event` `turn/end` → `agent.followup()` | a result that does not match what the user asked for |

The reviewer replies with exactly `NO_CONCERNS` when there is nothing to say (a silent pass), or with concrete advice. Advice is injected as plugin-sourced context (`source.kind: review-loop`) — never faked as a message from the user.

Pure-conversation turns (no tool calls) skip the end-of-turn review: there is nothing to verify, and a "write your reply again" follow-up would just be noise.

### Plan mode

`consult_reviewer` also accepts `mode: "plan"`: instead of reviewing, the advisor writes an ordered task plan — goal, steps with an acceptance check each, and risks. The plan is saved to `.review-loop/plans/plan-<date>.md` (relative to the session workspace, configurable) so an interrupted task can be resumed, and the main model executes it.

The tool description teaches the main model a three-level routing rule:

| Level | When | What to do |
|---|---|---|
| L0 | a question, a lookup, a small single-file change, conversation | no advisor call |
| L1 | a moderate task with a clear approach | call `mode: review` |
| L2 | 2+ files, explicit acceptance criteria, a repeated failure, or dependent steps | quick recon, then `mode: plan` |

A plan may be downgraded or upgraded mid-task; deviations are declared at the next review so the advisor can compare plan against progress.

## How it works

1. The reviewer gets a re-rendered transcript (`<user>`, `<assistant>`, `<prev_model_think>`, `<tool_call>`, `<tool_result>`), plus a pinned `<current_task>` block of the most recent user statements. Long transcripts are trimmed head+tail with an explicit omission marker; one huge tool result is capped.
2. The reviewer has **no tools** and is told it is not the agent: it cannot continue the task or write the answer.
3. A reply of `NO_CONCERNS` is dropped; anything else is wrapped and injected as plugin-sourced context.

## Install

```sh
# from a checkout
dsh plugin --profile web add /path/to/dsh-review-loop

# or straight from GitHub
dsh plugin --profile web add https://github.com/whansoer/dsh-review-loop
```

Restart DSH after installing. The plugin registers the `consult_reviewer` tool and a configuration page on the Plugins page.

You can also use **Plugins → Install a third-party plugin** in the web UI and paste the repository URL. If `dsh` is not on your PATH, run the CLI through the DSH installation you use, or use the web UI installer.

## Configure

**Web UI:** open **Plugins**, select **dsh-review-loop**, open the **review-loop** row's **Configure** page. It edits the enabled flag, mode, review interval, advisor provider/model, budgets, and plan settings. Saved values are applied live by the plugin; no restart is required.

**YAML:** the plugin's [`cordis.patch.yml`](cordis.patch.yml) is the configuration source for headless/TUI setups and for defaults. Edit it and restart DSH. A profile can also override the row:

```yaml
- id: review-loop
  name: dsh-review-loop
  config:
    enabled: true
    mode: both            # tool | proactive | both
    reviewEverySteps: 10  # proactive: one review every N model steps
    advisor:
      provider: deepseek-account   # must exist in your DSH profile
      model: deepseek-flash
    plan:
      enabled: true
      dir: .review-loop/plans      # relative to the session workspace
      maxPlanChars: 8000
    budget:
      maxInputChars: 60000
      maxAdviceChars: 6000
      timeoutMs: 300000
```

> Loader replaces `config` **wholesale**, never deep-merges. If you copy the row into your profile patch, restate every field you need.

`mode` controls what runs:

| Value | Behavior |
|---|---|
| `tool` | only explicit `consult_reviewer` calls (cheapest); automatic hooks are no-ops |
| `proactive` | automatic reviews only; `consult_reviewer` refuses calls in this mode |
| `both` | tool + automatic reviews |

The plugin registers both the tool and the runtime hooks once and reads the config live, so mode and budget changes from the settings page take effect without a reload. In `proactive` mode the tool stays registered but returns a disabled result if called; use the plugin row's switch to unload the plugin and remove it entirely. `enabled: false` is a soft switch with the same gating behavior.

`advisor.provider` / `advisor.model` must name a provider and model configured in your DSH profile. The default assumes the official `deepseek-account` route and `deepseek-flash`. The advisor is a plain extra LLM call; it does not need to be the same model as the main agent. Using a different model is the point — it gives a second opinion.

## Privacy and cost

- The advisor sees the rendered transcript (trimmed to `budget.maxInputChars`, with per-block caps). If the advisor is a cloud model, that transcript leaves your machine. Point `advisor` at a local route for sensitive content.
- Each advisor call appends one JSON line to `.review-loop-usage.jsonl` in the DSH process working directory: site (`tool` / `periodic` / `final` / `plan`), provider/model, transcript size, token counts when the provider reports them, outcome and duration. The file is best-effort and contains no transcript text. If the working directory is a git repo, add `.review-loop-usage.jsonl` to its `.gitignore`.
- Plan files land under `plan.dir` (default `.review-loop/plans`). Add `.review-loop/` to your project's `.gitignore` if generated plans should not be committed.
- Automatic reviews run every `reviewEverySteps` steps and after every turn that used tools; use `mode: tool` or raise `reviewEverySteps` to control cost.

## Limitations

- **DSH has no pre-delivery gate.** The end-of-turn review runs after the reply is written; a finding starts a follow-up turn that asks for a corrected reply. The user may see the first reply and then the correction.
- **Automatic reviews are experimental** in v0.1.0 (see [Status](#status)).
- The reviewer sees text only; image blocks become `[image]` in the transcript.
- Advice injected by the periodic path appears in the session as a plugin-sourced user message. Hiding it in the UI would need a client plugin (not implemented).
- Trimming can hide earlier evidence. The prompt tells the reviewer not to conclude "not done" from absence, but it can still happen.
- The settings page is web-only in v0.1.0; headless/TUI profiles configure the plugin through `cordis.patch.yml`.

## Development

Requirements: Node.js >= 22.19. Tests use the built-in test runner and need no DSH runtime:

```sh
npm test
```

Code layout:

| File | Responsibility |
|---|---|
| `lib/index.js` | plugin wiring: config schema, `consult_reviewer` tool, pre-step and turn-end hooks, usage log |
| `lib/config.js` | live config resolution for volatile Schemastery fields |
| `lib/client.js` | browser settings page (`plugins.row.config` slot, `configForms` writes) |
| `lib/prompts.js` | tool description, reviewer/plan system prompts, injection texts |
| `lib/transcript.js` | session transcript rendering, trimming, `lastUserKind` |
| `lib/protocol.js` | `NO_CONCERNS` parsing, plan extraction/truncation, message construction |
| `lib/plan-file.js` | plan file writing (fs/path only, unit-testable) |
| `tests/` | unit tests for config resolution, transcript rendering, and plan handling |

## License

[MIT](LICENSE)
