import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parsePlan } from '../lib/protocol.js';
import { savePlan } from '../lib/plan-file.js';

test('parsePlan keeps a tagged plan and normalizes the wrapper', () => {
  const raw = 'done\n<task-plan>\nGoal: x\nSteps:\n1. y\n</task-plan>\n';
  const r = parsePlan(raw);
  assert.equal(r.outcome, 'plan');
  assert.match(r.text, /^<task-plan>\nGoal: x/);
  assert.match(r.text, /<\/task-plan>$/);
});

test('parsePlan wraps an untagged reply', () => {
  const r = parsePlan('Goal: x\nSteps:\n1. y');
  assert.equal(r.outcome, 'plan');
  assert.match(r.text, /^<task-plan>/);
});

test('parsePlan returns empty for blank input', () => {
  assert.equal(parsePlan('   ').outcome, 'empty');
});

test('parsePlan keeps a plan whose body mentions the tag itself', () => {
  const raw = [
    'Here is the plan:',
    '<task-plan>',
    'Goal: x',
    'Steps:',
    '1. wrap the result in `<task-plan>...</task-plan>` tags',
    '2. stop',
    '</task-plan>',
  ].join('\n');
  const r = parsePlan(raw);
  assert.equal(r.outcome, 'plan');
  assert.match(r.text, /1\. wrap the result/);
  assert.match(r.text, /2\. stop/);
});

test('parsePlan truncates past maxChars', () => {
  const long = 'a'.repeat(50);
  const r = parsePlan(`<task-plan>${long}</task-plan>`, 10);
  assert.equal(r.outcome, 'plan');
  assert.match(r.text, /cut to fit/);
});

test('savePlan writes once under the configured dir and strips the wrapper', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'rlplan-'));
  try {
    const file = savePlan(cwd, '.review-loop/plans', '<task-plan>\nGoal: x\nSteps:\n1. y\n</task-plan>');
    assert.ok(file, 'savePlan should return a path');
    const rel = path.relative(cwd, file);
    assert.equal(rel, path.join('.review-loop', 'plans', path.basename(file)));
    assert.match(path.basename(file), /^plan-/);
    const content = fs.readFileSync(file, 'utf8');
    assert.match(content, /Goal: x/);
    assert.doesNotMatch(content, /<task-plan>/);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('savePlan resolves an absolute dir as-is', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'rlplan-'));
  try {
    const abs = path.join(cwd, 'plans');
    const file = savePlan(cwd, abs, '<task-plan>\nGoal: z\n</task-plan>');
    assert.ok(file);
    assert.equal(path.dirname(file), abs);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});
