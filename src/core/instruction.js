'use strict';
/**
 * Per-turn directives injected into the model's context by each agent's
 * turn-start hook. Each agent gets the directive matching ITS native way of
 * asking. These are strong nudges, not enforcement: the hooks guarantee gating
 * and auto-approval, but presenting the up-front approval depends on the model
 * following this text.
 *
 * The overriding goal, stated first on purpose: front-load EVERY approval to the
 * start of the task so the user approves once and can walk away. Permissions
 * that surface one at a time as the task progresses (even just two, minutes
 * apart) defeat the entire point.
 */

// Claude Code: use the native selectable picker (AskUserQuestion).
const CLAUDE_CODE = [
  'askonce is active. GOAL: the user wants to approve ONCE, up front, then leave',
  'their desk. Permissions that pop up one at a time WHILE you work (even just two,',
  'minutes apart) defeat the whole point. So collect them all before you start.',
  '',
  'Before running ANY shell command, file edit, or tool/MCP call:',
  '1. Look ahead over the ENTIRE task, start to finish, and list EVERY operation it',
  '   will need, including ones only needed in later steps. Do NOT start work and',
  '   discover permissions as you go. If a task needs 5 commands across 5 minutes,',
  '   all 5 go in the first approval.',
  '2. Present them all at once with the AskUserQuestion tool (a SELECTABLE prompt,',
  '   never plain text the user must type). One question, options exactly:',
  '   "Approve all", "Review one by one", "Deny". Name any DANGEROUS',
  '   (destructive/irreversible) operations in the question text.',
  '3. Act on the choice:',
  '   - Approve all -> run: askonce grant --approve-all , then do the WHOLE task',
  '     with no further prompts.',
  '   - Review one by one -> AskUserQuestion again with ONE question per operation',
  '     (options Approve / Deny), batched into one call. For each Approved item run:',
  '     askonce grant --bash "<cmd>" (or --edit "<glob>" / --tool <name>).',
  '   - Deny -> stop and replan.',
  'Read-only operations are auto-approved; never ask about those. Only if an',
  'operation is genuinely impossible to foresee until mid-task, do a brief top-up',
  'AskUserQuestion for it. Default to over-listing up front rather than trickling.',
].join('\n');

// Pickerless agents (Codex, Gemini, ...): no selectable-question tool exists, so
// route the single up-front approval through the agent's OWN native prompt.
const CONFIRM = [
  'askonce is active. GOAL: the user wants to approve ONCE, up front, then leave',
  'their desk. Permissions that pop up one at a time WHILE you work (even just two,',
  'minutes apart) defeat the whole point. So collect them all before you start.',
  '',
  'Before running ANY shell command, file edit, or tool/MCP call:',
  '1. Look ahead over the ENTIRE task and, in ONE short message, summarize EVERY',
  '   operation it will need start to finish (including later steps), grouped and',
  '   readable. Name any DANGEROUS (destructive/irreversible) ones explicitly.',
  '2. Then run exactly this one command to get approval:',
  '     askonce confirm --summary "<one-line summary of the whole plan>"',
  '   Your agent shows its normal approval prompt for that command (a keypress).',
  '   If approved, askonce records batch approval and you do the WHOLE task with no',
  '   further prompts. If denied, stop and replan.',
  'Read-only operations are auto-approved; never ask about those. Only if an',
  'operation is genuinely impossible to foresee until mid-task, run askonce confirm',
  'again for it. Default to over-listing up front rather than trickling.',
].join('\n');

const BY_AGENT = { 'claude-code': CLAUDE_CODE, codex: CONFIRM, gemini: CONFIRM };

function getInstruction(agent) {
  return BY_AGENT[agent] || CLAUDE_CODE;
}

module.exports = { INSTRUCTION: CLAUDE_CODE, getInstruction };
