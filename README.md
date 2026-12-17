# dsh-review-loop

**Second-opinion reviewer model for DeepSeek Harness (DSH) agents: on-demand review, periodic checks, end-of-turn review, and advisor-written task plans.**

[![CI](https://github.com/whansoer/dsh-review-loop/actions/workflows/test.yml/badge.svg)](https://github.com/whansoer/dsh-review-loop/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/github/license/whansoer/dsh-review-loop.svg?color=4f46e5)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.1--rc.2-4f46e5)](https://github.com/deepseek-ai/deepseek-harness)

> A second pair of eyes for your DSH agent. The main model does the work; a separate reviewer model checks it at the moments that matter and stays quiet when there is nothing to flag.

<p align="center">
  <img src="docs/social-preview.png" alt="dsh-review-loop: your agent says done; a second model checks." width="100%">
</p>

Long agentic tasks fail in a recognizable way: the agent says "done" — tests pass, the diff looks fine — but the user-visible part was never verified. `dsh-review-loop` adds a reviewer model to DSH that checks the work at the moments that matter and stays quiet when there is nothing to flag.

**Search keywords:** DeepSeek Harness, DSH plugin, DSH advisor, agent reviewer, second-opinion LLM, code review loop, agent self-review, autonomous coding agent, AI coding assistant, multi-model review, task planning, advisor model, local model review, agent guardrail.

[Quick start](#quick-start) · [What it catches](#what-it-catches) · [How it works](#how-it-works) · [Configuration](#configuration) · [FAQ](#faq) · [简体中文](README.zh-CN.md) · [中文介绍页](https://whansoer.github.io/dsh-review-loop/)

## Status

- **v0.1.0**, MIT, tested with **DSH 0.2.1-rc.2** on the Web surface.
- The tested path is the **on-demand tool** (`consult_reviewer`, both `review` and `plan` modes), plus the **Plugins-page settings UI** (open, edit, save).
- The **periodic review** and **end-of-turn review** are implemented but **experimental** — they have not been verified end to end here. Try them on a scratch session before relying on them.
- No benchmark has been run: the effects described here are design goals, not measured results.

## What it catches

An illustrative exchange, not a benchmark result:

> **User:** Fix the login button; don't break sign-in.
> **Assistant:** Fixed. All tests pass.
> **Reviewer:** Tests pass, but the button was never verified. Run the page or add a DOM check before calling it done.

The reviewer looks for the recurring failure modes:

- the agent declares a fix done without verifying the user-visible result;
- it repeats an action without making progress;
- it drifts from a constraint in the user's own words — a negation, a number, a boundary condition;
- it ignores a concrete problem from an earlier review.

It answers with exactly `NO_CONCERNS` when there is nothing to say, so a clean pass stays silent. When there is something to say, it writes only what the agent must change or check now.

## Who it is for

- **DSH users running multi-step coding tasks** — especially people pairing a fast local model with a stronger reviewer, or recovering from repeated "done, but the button still doesn't appear" turns.
- **People who already use a second model for review** and want it wired into the agent loop at controlled cost.
- **DSH plugin developers** looking for a working reference for tools, pre-step hooks, turn-end follow-ups, live settings, and a Plugins page UI.

Not for: chat-only use, anyone expecting the advisor to edit code (it has no tools), or a deployment where you cannot configure a second model route.

## Quick start

1. **Install the plugin**

   ```sh
   dsh plugin --profile web add https://github.com/whansoer/dsh-review-loop
   ```

   Or use **Plugins → Install a third-party plugin** in the web UI and paste the repository URL.

2. **Restart DSH.** The plugin registers `consult_reviewer` and adds a configuration page.

3. **Choose an advisor.** Open **Plugins → dsh-review-loop**, click the **review-loop** row with the `>` arrow, then **Configure**. Pick a provider/model your DSH profile already has.

   For a conservative first run, set **`mode` to `tool`** (explicit `consult_reviewer` calls only). Automatic review is experimental; turn it on in a scratch session when you are ready.

Requirements: DSH 0.2.1-rc.2 (tested), Node.js >= 22.19. The settings page is web-only in v0.1.0; headless/TUI profiles edit `cordis.patch.yml`.

## Three review points

| Point | Mechanism | What it catches |
|---|---|---|
| On demand | `consult_reviewer` tool (`mode: review`) | misread constraints, unverified claims, stuck loops, approach changes |
| Every N steps | `agent/pre-step` hook appends advice to the step's messages | repeated actions without progress |
| After a turn | `session/event` `turn/end` → `agent.followup()` | a result that does not match what the user asked for |

Advice is injected as plugin-sourced context (`source.kind: review-loop`) — never faked as a message from the user. Pure-conversation turns (no tool calls) skip the end-of-turn review: there is nothing to verify, and asking for a corrected reply would just be noise.

## Plan mode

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

## Settings page

<p align="center">
  <img src="docs/settings-page.png" alt="The Review Loop settings page in DSH: mode, review interval, advisor provider/model, budgets, and plan settings." width="760">
</p>

The page edits the same row config as the YAML below: enabled flag, mode, review interval, advisor provider/model (read live from your DSH model catalog), budgets, and plan settings. Saved values are applied live by the plugin; no restart is required. In `proactive` mode the `consult_reviewer` tool stays registered but refuses calls; use the plugin row's switch to unload the plugin and remove it entirely. `enabled: false` is a soft switch with the same gating behavior.

## Configuration

The plugin's [`cordis.patch.yml`](cordis.patch.yml) is the source for defaults and for headless/TUI setups. Edit it and restart DSH. A profile can also override the row:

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

`advisor.provider` / `advisor.model` must name a provider and model configured in your DSH profile. The default assumes the official `deepseek-account` route and `deepseek-flash`. The advisor is a plain extra LLM call; it does not need to be the same model as the main agent. Using a different model is the point — it gives a second opinion.

## Privacy and cost

- The advisor sees the rendered transcript (trimmed to `budget.maxInputChars`, with per-block caps). If the advisor is a cloud model, that transcript leaves your machine. Point `advisor` at a local route for sensitive content.
- Each advisor call appends one JSON line to `.review-loop-usage.jsonl` in the DSH process working directory: site (`tool` / `periodic` / `final` / `plan`), provider/model, transcript size, token counts when the provider reports them, outcome and duration. The file is best-effort and contains no transcript text. If the working directory is a git repo, add `.review-loop-usage.jsonl` to its `.gitignore`.
- Plan files land under `plan.dir` (default `.review-loop/plans`). Add `.review-loop/` to your project's `.gitignore` if generated plans should not be committed.
- Automatic reviews run every `reviewEverySteps` steps and after every turn that used tools; use `mode: tool` or raise `reviewEverySteps` to control cost.

## FAQ

**Why use a second model instead of a stronger main model?**
A different model on a fresh transcript catches different failures. This is a second opinion, not a replacement for the main model; it is called only at review points and can be a cheap or local model.

**Does the advisor edit my code or call tools?**
No. The reviewer has no tools and is told it is not the agent. It only returns advice or a plan; the main model still executes.

**What leaves my machine?**
The trimmed transcript goes to the provider/model you configure as `advisor`. If that route is cloud-hosted, it leaves your machine; use a local route for sensitive work. The plugin itself makes no network calls.

**Does it work with a local advisor?**
Yes. Point `advisor.provider` / `advisor.model` at any local route configured in your DSH profile. A local main model + local reviewer keeps content on your machine.

**Is automatic review ready?**
It is implemented, but experimental in v0.1.0. Start with `mode: tool` and try automatic reviews on a scratch session before relying on them.

**How much does it cost?**
Each review is an extra LLM call. Use `mode: tool`, raise `reviewEverySteps`, and lower `maxInputChars` / `maxAdviceChars` to bound it. The usage log records tokens when the provider reports them.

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

CI runs the suite on Node 22 and 24. Code layout:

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

## Contributing

Issues and pull requests are welcome. If you tried the plugin, a useful issue includes:

- DSH version and surface (Web / TUI / headless);
- main model / provider and advisor model / provider;
- `mode` and the relevant config;
- what the reviewer caught — or the failure you expected it to catch and it missed.

If this catches a bad "done" for you, a star helps other DSH users find it.

## License

[MIT](LICENSE). This is an unofficial community plugin and is not affiliated with DeepSeek.
