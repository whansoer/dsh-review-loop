import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveConfig } from '../lib/config.js';

const vol = (value) => ({ get: () => value });

test('resolveConfig unwraps nested volatile values', () => {
  const config = {
    enabled: vol(true),
    mode: vol('tool'),
    reviewEverySteps: vol(20),
    advisor: { provider: vol('example-provider'), model: vol('example-model') },
    plan: { enabled: vol(true), dir: vol('plans/sample'), maxPlanChars: vol(8000) },
    budget: { maxInputChars: vol(60000), maxAdviceChars: vol(6000), timeoutMs: vol(300000) },
  };
  const live = resolveConfig(config);
  assert.equal(live.enabled, true);
  assert.equal(live.mode, 'tool');
  assert.equal(live.reviewEverySteps, 20);
  assert.deepEqual(live.advisor, { provider: 'example-provider', model: 'example-model' });
  assert.equal(live.plan.dir, 'plans/sample');
  assert.equal(live.budget.maxInputChars, 60000);
});

test('resolveConfig reads volatile fields again on every call', () => {
  let mode = 'tool';
  const config = { mode: { get: () => mode } };
  assert.equal(resolveConfig(config).mode, 'tool');
  mode = 'both';
  assert.equal(resolveConfig(config).mode, 'both');
});

test('resolveConfig falls back to defaults and clamps the review interval', () => {
  const live = resolveConfig({ reviewEverySteps: vol(0) });
  assert.equal(live.enabled, true);
  assert.equal(live.mode, 'both');
  assert.equal(live.reviewEverySteps, 1);
  assert.deepEqual(live.advisor, { provider: 'deepseek-account', model: 'deepseek-flash' });
  assert.equal(live.plan.dir, '.review-loop/plans');
  assert.equal(live.budget.timeoutMs, 300000);
});
