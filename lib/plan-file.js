import fs from 'node:fs';
import path from 'node:path';

/**
 * Write one task plan into the workspace so an interrupted task can be resumed
 * and a later session can find the plan.
 *
 * Kept dependency-free (fs/path only) so the path handling is unit-testable
 * without the DSH runtime.
 *
 * @param {string} cwd - session workspace root.
 * @param {string} dir - plan directory, relative to the workspace root (absolute allowed).
 * @param {string} planText - the `<task-plan>`-wrapped plan.
 * @returns {string|undefined} absolute path written, when the write succeeded.
 */
export function savePlan(cwd, dir, planText) {
  try {
    const target = path.resolve(cwd, dir);
    fs.mkdirSync(target, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
    const file = path.join(target, `plan-${stamp}.md`);
    const body = String(planText).replace(/^<task-plan>\s*/i, '').replace(/\s*<\/task-plan>\s*$/i, '');
    fs.writeFileSync(file, `<!-- dsh-review-loop plan -->\n\n${body}\n`, 'utf8');
    return file;
  } catch {
    // Best-effort: a failed write never blocks the plan.
    return undefined;
  }
}
