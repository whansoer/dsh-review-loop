/**
 * dsh-review-loop — automatic advisor review for DeepSeek Harness.
 *
 * Three review points (the first is the model's own call, the latter two are
 * runtime-driven):
 *   1. before substantive work / when stuck: the model calls `consult_reviewer`;
 *   2. before the final reply goes out: the runtime reviews the turn and asks
 *      the model to write the reply again when the advisor found something.
 *
 * The advisor never receives tools and never continues the task. Its advice is
 * injected as plugin-sourced context, never as a fake user turn.
 *
 * @module dsh-review-loop
 */
import fs from 'node:fs';
import path from 'node:path';
import { BlockAssembler } from '@deepseek-ai/dsh-llm';
import z from '@deepseek-ai/schemastery';
import { resolveConfig } from './config.js';
import { failureText, PLAN_INTRO, PLAN_SYSTEM, REVIEW_SYSTEM, TOOL_DESCRIPTION } from './prompts.js';
import { savePlan } from './plan-file.js';
import { lastUserKind, renderTranscript } from './transcript.js';
import { parseAdvice, parsePlan, userMessage, wrapAdvice, wrapFinal } from './protocol.js';


/** Cordis plugin name used by loader diagnostics. */
export const name = 'review-loop';

/** Host services this plugin requires. */
export const inject = ['llm', 'tools', 'sessions'];

/**
 * Plugin configuration. Fields are volatile so DSH's settings service exposes
 * them as live form values; the plugin reads them through `resolveConfig`
 * instead of capturing the parsed config once at activation.
 */
export const Config = z.object({
  enabled: z.boolean().default(true).volatile(),
  /** Which review points run: only the tool, the runtime-driven checks, or both. */
  mode: z.union(['tool', 'proactive', 'both']).default('both').volatile(),
  /** Runtime-driven checks run every N model steps (pre-step) and after a turn ends. */
  reviewEverySteps: z.number().default(10).volatile(),
  advisor: z.object({
    provider: z.string().default('deepseek-account').volatile(),
    model: z.string().default('deepseek-flash').volatile(),
  }),
  /** mode=plan: the advisor writes a task plan (advisor plans, main model executes). */
  plan: z.object({
    enabled: z.boolean().default(true).volatile(),
    /** Where plan files land, relative to the workspace root. */
    dir: z.string().default('.review-loop/plans').volatile(),
    maxPlanChars: z.number().default(8000).volatile(),
  }),
  budget: z.object({
    maxInputChars: z.number().default(60000).volatile(),
    maxAdviceChars: z.number().default(6000).volatile(),
    timeoutMs: z.number().default(300000).volatile(),
  }),
});

/** One review failure becomes a plain sentence the model can act on. */
function describeError(error) {
  const message = error instanceof Error ? error.message : String(error);
  return message.length > 200 ? `${message.slice(0, 199)}…` : message;
}

/**
 * Append one advisor-call usage line, so the advisor bill is measurable.
 *
 * The main model's usage lands in the session log and `scripts/token-report.mjs`
 * reads it; the advisor runs on a bypass `ctx.llm.stream()` call, so without this
 * record its tokens are invisible. Best-effort: logging or file failures never
 * affect the review itself.
 *
 * @param ctx - plugin context (logger only).
 * @param config - resolved config, for provider/model attribution.
 * @param site - which review point spent this call: tool | periodic | final | plan.
 * @param transcriptChars - assembled transcript length before the call.
 * @param usage - TokenUsage from the adapter, when it reported one.
 * @param outcome - advice | no_concerns | failed.
 * @param startedAt - epoch ms when the call began.
 * @param sessionId - the reviewing agent's session, so records are attributable
 *   when several sessions run at once (the file is shared).
 */
function recordUsage(ctx, config, site, transcriptChars, usage, outcome, startedAt, sessionId) {
  const record = {
    time: new Date().toISOString(),
    session: sessionId ?? null,
    site,
    provider: config.advisor.provider,
    model: config.advisor.model,
    transcriptChars,
    budgetChars: config.budget.maxInputChars,
    inputTokens: usage?.inputTokens ?? null,
    cacheReadTokens: usage?.cacheReadTokens ?? null,
    cacheWriteTokens: usage?.cacheWriteTokens ?? null,
    outputTokens: usage?.outputTokens ?? null,
    reasoningTokens: usage?.reasoningTokens ?? null,
    totalTokens: usage?.totalTokens ?? null,
    outcome,
    durationMs: Date.now() - startedAt,
  };
  try {
    ctx.logger?.info?.('[review-loop] advisor usage', record);
  } catch {
    /* ignore logger failures */
  }
  try {
    fs.appendFileSync(config.usageFile ?? path.join(process.cwd(), '.review-loop-usage.jsonl'), `${JSON.stringify(record)}\n`, 'utf8');
  } catch {
    /* the audit file is best-effort */
  }
}

/**
 * Stream one advisor call and return its last text block.
 * @returns {Promise<{usage: object|undefined, text: string|undefined, failure: string|undefined}>}
 */
async function callAdvisor(ctx, config, system, transcript, signal) {
  const timeout = AbortSignal.timeout(config.budget.timeoutMs);
  const merged = signal === undefined ? timeout : AbortSignal.any([signal, timeout]);
  let usage;
  let failure;
  let text;
  try {
    const assembler = new BlockAssembler();
    for await (const chunk of ctx.llm.stream({
      provider: config.advisor.provider,
      model: config.advisor.model,
      system,
      messages: [{ role: 'user', content: [{ type: 'text', text: transcript }] }],
      temperature: 0,
      signal: merged,
    })) {
      assembler.push(chunk);
      if (chunk?.type === 'usage' && chunk.usage !== undefined) usage = chunk.usage;
      if (chunk?.type === 'finish') {
        if (chunk.usage !== undefined) usage = chunk.usage;
        if (chunk.reason?.kind === 'error' || chunk.reason?.kind === 'aborted') {
          failure = chunk.reason.failure?.code ?? 'review_failed';
          break;
        }
      }
    }
    if (failure === undefined) {
      const last = assembler.blocks().at(-1);
      if (last?.type === 'text') text = last.text;
      else failure = 'empty_reply';
    }
  } catch (error) {
    failure = describeError(error);
  }
  return { usage, text, failure };
}

/**
 * Ask the advisor model to review one transcript.
 * @returns {Promise<{outcome: string, text: string}>}
 */
async function runReview(ctx, config, transcript, signal, site = 'tool', sessionId) {
  const startedAt = Date.now();
  const { usage, text, failure } = await callAdvisor(ctx, config, REVIEW_SYSTEM, transcript, signal);
  const result = failure !== undefined
    ? { outcome: 'failed', text: failureText(failure) }
    : parseAdvice(text, config.budget.maxAdviceChars);
  recordUsage(ctx, config, site, transcript.length, usage, result.outcome, startedAt, sessionId);
  return result;
}

/**
 * Ask the advisor model for a task plan (mode=plan): the advisor plans, the
 * main model executes.
 * @returns {Promise<{outcome: string, text: string}>}
 */
async function runPlan(ctx, config, transcript, signal, session) {
  const startedAt = Date.now();
  const { usage, text, failure } = await callAdvisor(ctx, config, PLAN_SYSTEM, transcript, signal);
  let result = failure !== undefined
    ? { outcome: 'failed', text: failureText(failure) }
    : parsePlan(text, config.plan.maxPlanChars);
  recordUsage(ctx, config, 'plan', transcript.length, usage, result.outcome, startedAt, session?.id);
  if (result.outcome === 'plan') {
    const saved = savePlan(session?.header?.cwd ?? process.cwd(), config.plan.dir, result.text);
    result = {
      outcome: 'plan',
      text: [
        PLAN_INTRO,
        result.text,
        saved
          ? `The plan was also saved to ${saved}. Move it into the project folder if this task belongs to one.`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
    };
  }
  return result;
}

/** Register the on-demand advisor tool. */
function registerTool(ctx, config) {
  return ctx.tools.register({
    name: 'consult_reviewer',
    description: TOOL_DESCRIPTION,
    // `parameters` must be a complete JSON Schema (root type: "object").
    // ctx.tools.register() does not compile a plain property map like defineTool()
    // does; strict gateways reject it with:
    // tools[N].function.parameters must be a JSON Schema of type object.
    parameters: {
      type: 'object',
      properties: {
        mode: {
          type: 'string',
          enum: ['review', 'plan'],
          description: 'review (default) = the advisor reviews your work; plan = the advisor writes a task plan. Use plan for L2 tasks after a quick recon.',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          outcome: { type: 'string' },
          text: { type: 'string' },
        },
        required: ['outcome', 'text'],
        additionalProperties: false,
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.text ?? '') }],
    },
    execute: async (args, exec) => {
      const agent = exec.agent;
      if (agent === undefined) return { outcome: 'failed', text: failureText('no_agent') };
      const live = resolveConfig(config);
      if (!live.enabled) return { outcome: 'failed', text: failureText('disabled') };
      if (live.mode === 'proactive') return { outcome: 'failed', text: failureText('tool_disabled') };
      const transcript = renderTranscript(agent.session, live.budget.maxInputChars);
      if (args?.mode === 'plan') {
        if (!live.plan.enabled) return { outcome: 'failed', text: failureText('plan_disabled') };
        return runPlan(ctx, live, transcript, exec.signal, agent.session);
      }
      return runReview(ctx, live, transcript, exec.signal, 'tool', agent.session?.id);
    },
  });
}

/** Install the tool and, when enabled, the runtime-driven reviews. Never throws: a broken activation leaves the plugin inert instead of blocking the host boot. */
export function apply(ctx, config) {
  try {
    install(ctx, config);
  } catch (error) {
    ctx.logger?.error?.('[review-loop] failed to activate; the plugin stays inert', { error: describeError(error) });
  }
}

/**
 * Register the runtime-driven review hooks. Handlers read the live config on
 * every event, so edits made on the settings page take effect without a reload.
 * @returns the effect disposer.
 */
function registerRuntimeChecks(ctx, config) {
  const liveAgents = new Map();
  const stepCounts = new Map();
  const reviewedTurns = new Set();

  return ctx.effect(() => {
    const disposers = [
      ctx.on('agent/created', (payload) => {
        if (payload?.agent) liveAgents.set(payload.agent.id, payload.agent);
      }),
      ctx.on('agent/status', (payload) => {
        if (payload?.agent) liveAgents.set(payload.agent.id, payload.agent);
      }),
      ctx.on('agent/disposed', (payload) => {
        if (payload?.agent) liveAgents.delete(payload.agent.id);
      }),
      // Periodic review: append advice to the messages admitted by the next step.
      ctx.on('agent/pre-step', async (payload, next) => {
        const decision = await next();
        if (decision.kind !== 'enter') return decision;
        const agent = payload?.agent;
        if (agent === undefined) return decision;
        const live = resolveConfig(config);
        if (!live.enabled || live.mode === 'tool') return decision;
        if (lastUserKind(agent.session) === 'review-loop') return decision;
        const count = (stepCounts.get(agent.id) ?? 0) + 1;
        stepCounts.set(agent.id, count);
        if (count < live.reviewEverySteps) return decision;
        stepCounts.set(agent.id, 0);
        try {
          const transcript = renderTranscript(agent.session, live.budget.maxInputChars);
          const result = await runReview(ctx, live, transcript, payload.signal, 'periodic', agent.session?.id);
          if (result.outcome !== 'advice') return decision;
          const after = resolveConfig(config);
          if (!after.enabled || after.mode === 'tool') return decision;
          return { ...decision, messages: [...decision.messages, userMessage(wrapAdvice(result.text))] };
        } catch (error) {
          ctx.logger?.warn?.('[review-loop] periodic review failed', { session: agent.id, error: describeError(error) });
          return decision;
        }
      }),
      // Post-turn review: the reply is already written, so a finding asks the
      // model for a corrected reply in a follow-up turn (DSH has no pre-delivery gate).
      ctx.on('session/event', (session, event) => {
        if (event?.type !== 'turn/end') return;
        const reason = event.data?.reason;
        if (reason?.kind === 'aborted' || reason?.kind === 'error') return;
        const key = `${session.id}:${event.data?.turn}`;
        if (reviewedTurns.has(key)) return;
        reviewedTurns.add(key);
        if (reviewedTurns.size > 500) reviewedTurns.clear();
        const agent = liveAgents.get(session.id);
        if (agent === undefined) {
          return;
        }
        const live = resolveConfig(config);
        if (!live.enabled || live.mode === 'tool') return;
        // Never review the turn our own advice started: that would loop.
        const kind = lastUserKind(session);
        if (kind === 'review-loop') return;
        // Pure-conversation turn (no tool calls, no file writes): nothing to
        // verify, and asking for a corrected reply would be noise.
        const turn = event.data?.turn;
        const hadToolCall = session.snapshotEvents().some((ev) => ev?.type === 'tool/call' && ev.data?.turn === turn);
        if (!hadToolCall) return;
        void (async () => {
          try {
            const transcript = renderTranscript(session, live.budget.maxInputChars);
            const result = await runReview(ctx, live, transcript, undefined, 'final', session.id);
            if (result.outcome !== 'advice') return;
            const after = resolveConfig(config);
            if (!after.enabled || after.mode === 'tool') return;
            agent.followup(userMessage(wrapFinal(result.text)));
            ctx.logger?.info?.('[review-loop] final review advice injected', { session: session.id, turn: event.data.turn });
          } catch (error) {
            ctx.logger?.warn?.('[review-loop] final review failed', { session: session.id, error: describeError(error) });
          }
        })();
      }),
    ];
    return () => {
      for (const dispose of disposers) {
        try {
          dispose?.();
        } catch {
          /* ignore disposal failures */
        }
      }
      liveAgents.clear();
      stepCounts.clear();
      reviewedTurns.clear();
    };
  }, 'review-loop runtime reviews');
}

function install(ctx, config) {
  ctx.logger?.info?.('[review-loop] advisor usage log', { file: resolveConfig(config).usageFile });

  // Register both surfaces once. The handlers read the live config on every
  // operation, so the settings page can switch modes without remounting the
  // plugin. Unloading the plugin row removes both registrations.
  ctx.effect(() => registerTool(ctx, config), 'review-loop tool');
  registerRuntimeChecks(ctx, config);
}
