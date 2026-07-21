'use strict';
/**
 * `askonce confirm --summary "<plan>"` - the approval gate for agents that have
 * no picker tool (e.g. Codex).
 *
 * The model is told to run this ONE command before doing the work. Unlike
 * `grant`, `confirm` is NOT auto-allowed by the decision engine, so it triggers
 * the agent's OWN native approval prompt (a keypress). If the user approves that
 * prompt, this command runs and records batch approval for the turn; every
 * later operation is then auto-approved. If the user denies the prompt, the
 * command never runs and nothing is granted.
 *
 * In short: the human's yes/no on this command IS the batch approval, expressed
 * through the agent's native UI instead of a typed answer.
 */
const grantStore = require('../core/grant');

function run(args) {
  const key = args.key || process.cwd();
  const nowIso = new Date().toISOString();
  const grant = grantStore.read(key) || grantStore.empty(key, nowIso);
  if (!grant.createdAt) grant.createdAt = nowIso;
  grant.approveAll = true;
  // Marks this grant as genuinely user-approved: `confirm` only runs after the
  // user approves the agent's native prompt for it. Enforce mode honors only
  // grants carrying this flag, so the model cannot self-approve via `grant`.
  grant.approvedByUser = true;
  grantStore.write(key, grant);

  const summary = args.summary || (args._ && args._.join(' ')) || 'all planned operations';
  process.stdout.write(`askonce: approved for this turn (${summary})\n`);
  return 0;
}

module.exports = { run };
