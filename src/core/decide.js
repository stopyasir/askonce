'use strict';
/**
 * The one decision function. Given an operation, the active grant, and config,
 * return one of: 'allow' | 'ask' | 'deny'.
 *
 *   allow -> run it, no prompt
 *   ask   -> fall through to the agent's normal permission prompt
 *   deny  -> block outright
 *
 * Modes (config.settings.mode):
 *  - 'default'     : nudge the model to batch-approve up front (best-effort).
 *  - 'danger-only' : auto-approve EVERYTHING except operations on the danger
 *                    list, which fall through to the agent's native prompt.
 *                    Fully deterministic (no grant, no model cooperation): walk
 *                    away, get interrupted only for something destructive.
 */
const grantStore = require('./grant');

// Matches a *pure* askonce invocation with no shell chaining/expansion.
const ASKONCE_SELF = /^\s*(npx\s+(-y\s+)?)?askonce\s+(grant|reset|check|doctor|install|setup|status|list|enable|disable|mode)\b[^;&|`$()<>\n]*$/i;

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
  const mode = (config.settings && config.settings.mode) || 'default';

  if (op.kind === 'bash' && isAskonceSelfCommand(op.command)) {
    return { decision: 'allow', reason: 'askonce internal command' };
  }
  if (op.readonly && config.settings.autoApproveReadonly) {
    return { decision: 'allow', reason: 'read-only operation' };
  }

  // danger-only: only dangerous operations prompt; everything else auto-runs.
  // No grant needed, so this does not depend on the model doing anything.
  if (mode === 'danger-only') {
    if (op.dangerous) {
      return { decision: 'ask', reason: 'dangerous operation (danger-only mode)' };
    }
    return { decision: 'allow', reason: 'auto-approved (danger-only mode)' };
  }

  // default (nudge) mode:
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
