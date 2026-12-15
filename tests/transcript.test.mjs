import assert from 'node:assert/strict';
import test from 'node:test';
import { lastUserKind, renderTranscript } from '../lib/transcript.js';

/** Build a fake session surface from a list of events. */
function session(events) {
  return {
    surface: { nodes: events.map((_, index) => index) },
    snapshotEvents: () => events,
  };
}

const user = (text, kind = 'user') => ({
  type: 'user/message',
  data: { source: { kind }, content: [{ type: 'text', text }] },
});

const assistant = (text, reasoning, calls = []) => ({
  type: 'assistant/message',
  data: {
    message: {
      content: [
        ...(reasoning ? [{ type: 'reasoning', text: reasoning }] : []),
        ...calls.map(({ id, name, args = '{}' }) => ({ type: 'tool-call', id, name, arguments: args })),
        { type: 'text', text },
      ],
    },
  },
});

const toolResult = (callId, text) => ({
  type: 'tool/result',
  data: {
    message: {
      toolCallId: callId,
      source: { kind: 'tool', callId },
      isError: false,
      content: [{ type: 'text', text }],
    },
  },
});

test('renders user, assistant and tool result in tagged form', () => {
  const out = renderTranscript(
    session([
      user('build it'),
      assistant('done', 'thinking', [{ id: 'call-read', name: 'read' }]),
      toolResult('call-read', 'file body'),
    ]),
    10000,
  );
  assert.match(out, /<user>\nbuild it\n<\/user>/);
  assert.match(out, /<prev_model_think>\nthinking\n<\/prev_model_think>/);
  assert.match(out, /<tool_call name="read">\{\}<\/tool_call>/);
  assert.match(out, /<tool_result name="read" error="false">\nfile body\n<\/tool_result>/);
  assert.match(out, /<current_task>\nbuild it\n<\/current_task>/);
});

test('skips summaries, plugin injections and tool-sourced user messages', () => {
  const events = [
    user('old summary', 'compact-checkpoint'),
    user('injected advice', 'review-loop'),
    user('tool output', 'tool'),
    user('real request'),
  ];
  const out = renderTranscript(session(events), 10000);
  assert.doesNotMatch(out, /old summary/);
  assert.doesNotMatch(out, /injected advice/);
  assert.doesNotMatch(out, /tool output/);
  assert.match(out, /<user>\nreal request\n<\/user>/);
});

test('pins the most recent user statement even when the transcript is trimmed', () => {
  const filler = 'x'.repeat(5000);
  const events = [user('the real task'), assistant(filler), toolResult('call-bash', filler), assistant(filler)];
  const out = renderTranscript(session(events), 3000);
  assert.match(out, /<current_task>\nthe real task\n<\/current_task>/);
  assert.match(out, /\[Earlier messages omitted/);
  assert.ok(out.length < 4000, `expected trimmed output, got ${out.length}`);
});

test('caps a single huge block so one tool result cannot fill the budget', () => {
  const events = [user('task'), toolResult('call-grep', 'y'.repeat(50000))];
  const out = renderTranscript(session(events), 20000);
  assert.match(out, /…\[truncated\]/);
  assert.ok(out.length < 9000, `expected per-block cap, got ${out.length}`);
});

test('lastUserKind reports the most recent user-level source', () => {
  assert.equal(lastUserKind(session([user('a'), user('advice', 'review-loop')])), 'review-loop');
  assert.equal(lastUserKind(session([user('a'), assistant('b')])), 'user');
});
