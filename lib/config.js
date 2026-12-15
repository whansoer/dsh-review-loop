import path from 'node:path';

/**
 * Schemastery's `.volatile()` fields arrive as getter-backed references.
 * Unwrap them without pulling in the host's cosmokit runtime: our config only
 * holds primitives and plain objects, so a `get()` method identifies a reference.
 */
function isVolatileRef(value) {
  return value !== null && typeof value === 'object' && typeof value.get === 'function';
}

/** Unwrap volatile references into a detached plain value. */
export function plainConfig(value) {
  if (isVolatileRef(value)) return plainConfig(value.get());
  if (Array.isArray(value)) return value.map(plainConfig);
  if (value === null || typeof value !== 'object') return value;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, plainConfig(child)]));
}

/**
 * Read the live plugin configuration. Call this at the moment an operation runs:
 * volatile fields can change without the plugin being remounted.
 * @param {object} config - the config object passed to apply().
 */
export function resolveConfig(config) {
  const raw = plainConfig(config) ?? {};
  const advisor = raw.advisor ?? {};
  const plan = raw.plan ?? {};
  const budget = raw.budget ?? {};
  return {
    enabled: raw.enabled !== false,
    mode: raw.mode === 'tool' || raw.mode === 'proactive' || raw.mode === 'both' ? raw.mode : 'both',
    reviewEverySteps: Math.max(1, Math.floor(raw.reviewEverySteps ?? 10)),
    advisor: {
      provider: advisor.provider ?? 'deepseek-account',
      model: advisor.model ?? 'deepseek-flash',
    },
    plan: {
      enabled: plan.enabled !== false,
      dir: plan.dir ?? '.review-loop/plans',
      maxPlanChars: plan.maxPlanChars ?? 8000,
    },
    budget: {
      maxInputChars: budget.maxInputChars ?? 60000,
      maxAdviceChars: budget.maxAdviceChars ?? 6000,
      timeoutMs: budget.timeoutMs ?? 300000,
    },
    // Absolute on purpose: the host process cwd is not necessarily the session
    // workspace, so the audit path is fixed once instead of being guessed.
    usageFile: path.join(process.cwd(), '.review-loop-usage.jsonl'),
  };
}
