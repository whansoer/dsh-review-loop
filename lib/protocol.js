import { randomUUID } from 'node:crypto';
import { ADVICE_INTRO, FINAL_INTRO, NO_CONCERNS, NO_CONCERNS_MESSAGE } from './prompts.js';

const TRIM_MARKER = '\n[The advice was cut to fit the conversation.]';
const PLAN_TRIM_MARKER = '\n[The plan was cut to fit the conversation.]';

/** Parse one advisor reply into a fixed outcome. */
export function parseAdvice(raw, maxChars = 6000) {
  const text = String(raw ?? '').trim();
  if (!text) return { outcome: 'empty', text: '' };
  const bare = text.replace(/^[*_`\s]+|[*_`.!\s]+$/gu, '');
  if (bare === NO_CONCERNS) return { outcome: 'no_concerns', text: NO_CONCERNS_MESSAGE };
  const trimmed = text.length > maxChars ? `${text.slice(0, maxChars)}${TRIM_MARKER}` : text;
  return { outcome: 'advice', text: trimmed };
}

/** Parse one advisor reply as a task plan (mode=plan). */
export function parsePlan(raw, maxChars = 8000) {
  const text = String(raw ?? '').trim();
  if (!text) return { outcome: 'empty', text: '' };
  // The plan body may itself mention <task-plan> (the advisor explaining the
  // format), so match from the first opening tag to the LAST closing tag —
  // a non-greedy match would cut the plan at the first mention.
  const open = text.indexOf('<task-plan>');
  const close = text.lastIndexOf('</task-plan>');
  const body = (open !== -1 && close > open ? text.slice(open + '<task-plan>'.length, close) : text).trim();
  if (!body) return { outcome: 'empty', text: '' };
  const trimmed = body.length > maxChars ? `${body.slice(0, maxChars)}${PLAN_TRIM_MARKER}` : body;
  return { outcome: 'plan', text: `<task-plan>\n${trimmed}\n</task-plan>` };
}

/** Wrap mid-run advice for injection as context. */
export function wrapAdvice(text) {
  return `${ADVICE_INTRO}\n\n<advice>\n${text}\n</advice>`;
}

/** Wrap final-review advice and ask for the reply to be written again. */
export function wrapFinal(text) {
  return `${FINAL_INTRO}\n\n<advice>\n${text}\n</advice>`;
}

/** Build one plugin-sourced user message (the shape agent.inject/followup accept). */
export function userMessage(text) {
  return {
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text: String(text ?? '') }],
    source: { kind: 'review-loop' },
  };
}
