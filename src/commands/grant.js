'use strict';
/**
 * `askonce grant`: record what the user approved for this turn.
 *
 *   askonce grant --approve-all
 *   askonce grant --bash "npm test" --bash "git add -A" --edit "src/**"
 *   askonce grant --tool mcp__github__create_issue
 *
 * Keyed by cwd by default so the PreToolUse hook (which sees the same cwd) reads
 * the same grant. The skill invokes this after you approve the batch.
 */
const grantStore = require('../core/grant');
const { asArray } = require('../core/io');

function run(args) {
  const key = args.key || process.cwd();
  const nowIso = new Date().toISOString();
  const grant = grantStore.read(key) || grantStore.empty(key, nowIso);
  if (!grant.createdAt) grant.createdAt = nowIso;

  if (args['approve-all']) grant.approveAll = true;

  const mode = args.prefix ? 'prefix' : 'exact';
  for (const cmd of asArray(args.bash)) {
    if (typeof cmd === 'string') grantStore.addEntry(grant, { kind: 'bash', value: cmd, mode });
  }
  for (const glob of asArray(args.edit)) {
    if (typeof glob === 'string') grantStore.addEntry(grant, { kind: 'edit', value: glob, mode: 'glob' });
  }
  for (const tool of asArray(args.tool)) {
    if (typeof tool === 'string') {
      const kind = /^mcp__/.test(tool) ? 'mcp' : 'other';
      grantStore.addEntry(grant, { kind, value: tool, mode: 'tool' });
    }
  }

  const p = grantStore.write(key, grant);
  const summary = grant.approveAll
    ? 'approve-all for this turn'
    : `${(grant.entries || []).length} operation(s) approved`;
  process.stdout.write(`askonce: grant recorded (${summary}) -> ${p}\n`);
  return 0;
}

module.exports = { run };
