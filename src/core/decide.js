'use strict';
/**
 * The one decision function. Given an operation, the active grant, and config,
 * return one of: 'allow' | 'ask' | 'deny'.
 *
 *   allow -> run it, no prompt
 *   ask   -> fall through to the agent's normal permission prompt
 *   deny  -> block outright
 *
 * Behavior is driven by config.settings.mode:
 *   'default'     - nudge the model to batch-approve up front (best-effort).
 *   'enforce'     - BLOCK any un-approved action until the user approves via
 *                   `askonce confirm`. Deterministic; does not rely on the model.
 *   'danger-only' - auto-approve everything except danger-list operations, which
 *                   fall through to the native prompt. Deterministic.
 */
const grantStore = require('./grant');

// Matches a *pure* askonce invocation with no shell chaining/expansion.
const ASKONCE_SELF = /^\s*(npx\s+(-y\s+)?)?askonce\s+(grant|reset|check|doctor|install|setup|status|list|enable|disable|enforce|mode)\b[^;&|`$()<>\n]*$/i;
// `askonce confirm` is the user-facing approval gate; it must reach the agent's
// native prompt (never auto-allowed, never denied), so it is handled specially.
const ASKONCE_CONFIRM = /^\s*(npx\s+(-y\s+)?)?askonce\s+confirm\b[^;&|`$()<>\n]*$/i;

function isAskonceSelfCommand(command) {
  return typeof command === 'string' && ASKONCE_SELF.test(command);
}
function isAskonceConfirmCommand(command) {
  return typeof command === 'string' && ASKONCE_CONFIRM.test(command);
}

// Shown to the model when enforce mode blocks an action. Must be actionable.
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
  const mode = (config.settings && config.settings.mode) || 'default';

  // The approval gate always goes to the native prompt (so the user can approve
  // it); never auto-allow or deny it.
  if (op.kind === 'bash' && isAskonceConfirmCommand(op.command)) {
    return { decision: 'ask', reason: 'askonce confirm (approval gate)' };
  }
  // askonce's own management/internal commands run freely. (A grant created by
  // `askonce grant` is not marked user-approved, so it cannot bypass enforce.)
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

  // danger-only: safe operations auto-run; DANGEROUS ones need the user's OK.
  // The model asks via the same AskUserQuestion picker as default mode (but only
  // for dangerous ops), which records a grant -> we allow it. Without a grant we
  // fall back to the agent's native prompt so a dangerous op is never silent.
  if (mode === 'danger-only') {
    if (!op.dangerous) {
      return { decision: 'allow', reason: 'auto-approved (danger-only mode)' };
    }
    if (grant && (grant.approveAll || grantStore.matches(grant, op))) {
      return { decision: 'allow', reason: 'dangerous op approved for this turn' };
    }
    return { decision: 'ask', reason: 'dangerous operation needs approval' };
  }

  // Grant coverage (used by 'default' and 'enforce'). In enforce mode the grant
  // must be one the USER actually approved (via `askonce confirm`), so the model
  // cannot self-grant past the gate.
  const matched = grant && (grant.approveAll || grantStore.matches(grant, op));
  const userApproved = mode !== 'enforce' || (grant && grant.approvedByUser === true);
  if (matched && userApproved) {
    return { decision: 'allow', reason: grant.approveAll ? 'covered by batch approval' : 'individually approved' };
  }

  if (mode === 'enforce') {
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
