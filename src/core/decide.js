'use strict';
/**
 * The one decision function. Given an operation, the active grant, and config,
 * return one of: 'allow' | 'ask' | 'deny'.
 *
 *   allow -> run it, no prompt
 *   ask   -> fall through to the agent's normal permission prompt
 *   deny  -> block outright
 *
 * Design choices baked in here:
 *  - askonce's OWN commands are always allowed, so recording a grant never
 *    itself triggers a prompt (the chicken-and-egg problem).
 *  - read-only operations are auto-allowed (configurable).
 *  - "approve all" for the turn means exactly that: everything the user was
 *    shown (dangerous ops included, since they were flagged in the batch).
 *  - we never invent a 'deny'; unknown operations just 'ask'. Blocking is left
 *    to the agent + the human, not to a guess.
 */
const grantStore = require('./grant');

// Matches a *pure* askonce invocation with no shell chaining/expansion.
// e.g. "askonce grant --approve-all", "npx askonce reset".
const ASKONCE_SELF = /^\s*(npx\s+(-y\s+)?)?askonce\s+(grant|reset|check|doctor|install|setup|status|list)\b[^;&|`$()<>\n]*$/i;

function isAskonceSelfCommand(command) {
  return typeof command === 'string' && ASKONCE_SELF.test(command);
}

/**
 * @param {object} op     operation descriptor from classify()
 * @param {object|null} grant  active grant (or null)
 * @param {object} config
 * @returns {{decision:'allow'|'ask'|'deny', reason:string}}
 */
function decide(op, grant, config) {
  if (op.kind === 'bash' && isAskonceSelfCommand(op.command)) {
    return { decision: 'allow', reason: 'askonce internal command' };
  }
  if (op.readonly && config.settings.autoApproveReadonly) {
    return { decision: 'allow', reason: 'read-only operation' };
  }
  if (!grant) {
    return { decision: 'ask', reason: 'no active grant for this turn' };
  }
  if (grant.approveAll) {
    return { decision: 'allow', reason: 'covered by batch approval' };
  }
  if (grantStore.matches(grant, op)) {
    return { decision: 'allow', reason: 'individually approved' };
  }
  return { decision: 'ask', reason: 'not in approved set' };
}

/**
 * Shim variant (Tier 3). A PATH command-shim can't see the agent's whole plan,
 * so it only gates *dangerous* commands: safe commands pass straight through,
 * dangerous ones need an active grant or an interactive OK.
 */
function decideShim(op, grant, config) {
  if (op.kind === 'bash' && isAskonceSelfCommand(op.command)) {
    return { decision: 'allow', reason: 'askonce internal command' };
  }
  if (!op.dangerous) {
    return { decision: 'allow', reason: 'not a dangerous command' };
  }
  if (grant && grant.approveAll) {
    return { decision: 'allow', reason: 'approved for this shell' };
  }
  if (grant && grantStore.matches(grant, op)) {
    return { decision: 'allow', reason: 'individually approved' };
  }
  return { decision: 'ask', reason: 'dangerous command needs confirmation' };
}

module.exports = { decide, decideShim, isAskonceSelfCommand };
