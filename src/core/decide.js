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
const ASKONCE_SELF = /^\s*(npx\s+(-y\s+)?)?askonce\s+(grant|reset|check|doctor|install|setup|status|list|enable|disable|enforce)\b[^;&|`$()<>\n]*$/i;
// `askonce confirm` is the user-facing approval gate, handled specially (it must
// reach the agent's native prompt), so it is NOT in the self-allow set.
const ASKONCE_CONFIRM = /^\s*(npx\s+(-y\s+)?)?askonce\s+confirm\b[^;&|`$()<>\n]*$/i;

function isAskonceSelfCommand(command) {
  return typeof command === 'string' && ASKONCE_SELF.test(command);
}
function isAskonceConfirmCommand(command) {
  return typeof command === 'string' && ASKONCE_CONFIRM.test(command);
}

// Shown to the model when enforce mode blocks an action. It must be actionable:
// tell the model exactly how to get unblocked (one user-facing approval).
const ENFORCE_REASON = [
  'askonce enforce mode: you must get the user\'s approval BEFORE running anything.',
  'Summarize the whole task in one short message, then run exactly:',
  'askonce confirm --summary "<one-line plan>". That shows the user a single',
  'approval prompt. Do NOT retry this action until it is approved.',
].join(' ');

/**
 * @param {object} op     operation descriptor from classify()
 * @param {object|null} grant  active grant (or null)
 * @param {object} config
 * @returns {{decision:'allow'|'ask'|'deny', reason:string}}
 */
function decide(op, grant, config) {
  const enforce = !!(config.settings && config.settings.enforce);

  // The approval gate itself always goes to the native prompt (never auto-allow,
  // never deny), so the user can approve it.
  if (op.kind === 'bash' && isAskonceConfirmCommand(op.command)) {
    return { decision: 'ask', reason: 'askonce confirm (approval gate)' };
  }
  // askonce's own management/internal commands run freely (recording a grant
  // must not itself prompt). Note: a grant created this way is not marked
  // user-approved, so under enforce it does not by itself unblock anything.
  if (op.kind === 'bash' && isAskonceSelfCommand(op.command)) {
    return { decision: 'allow', reason: 'askonce internal command' };
  }
  // Communication/planning tools are never gated.
  if (op.kind === 'meta') {
    return { decision: 'allow', reason: 'communication/planning tool' };
  }
  if (op.readonly && config.settings.autoApproveReadonly) {
    return { decision: 'allow', reason: 'read-only operation' };
  }

  // Is this operation covered by an active grant? In enforce mode the grant must
  // be one the USER actually approved (via `askonce confirm`), so the model
  // cannot self-grant its way past the gate.
  const matched = grant && (grant.approveAll || grantStore.matches(grant, op));
  const userApproved = !enforce || (grant && grant.approvedByUser === true);
  if (matched && userApproved) {
    return { decision: 'allow', reason: grant.approveAll ? 'covered by batch approval' : 'individually approved' };
  }

  if (enforce) {
    return { decision: 'deny', reason: ENFORCE_REASON };
  }
  return { decision: 'ask', reason: grant ? 'not in approved set' : 'no active grant for this turn' };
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

module.exports = { decide, decideShim, isAskonceSelfCommand, isAskonceConfirmCommand };
