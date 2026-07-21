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
  'askonce is active. GOAL: the user approves ONCE, up front, then leaves their',
  'desk. Permissions that pop up one at a time WHILE you work defeat that.',
  '',
  'Before running ANY shell command, file edit, or tool/MCP call, look ahead over',
  'the ENTIRE task (start to finish, including later steps) and count the operations',
  'that will need approval. Read-only ops (Read, Grep, Glob, LS, search) never',
  'count, they are auto-approved. Then:',
  '- ZERO need approval -> just proceed.',
  '- EXACTLY ONE -> do NOT use the picker; just run it and let Claude\'s normal',
  '  single prompt handle it. Batching one thing is pointless.',
  '- TWO OR MORE -> you MUST collect them into ONE up-front approval before starting',
  '  ANY of them, using the AskUserQuestion tool (a SELECTABLE prompt, never plain',
  '  text). One question, options exactly "Approve all", "Review one by one",',
  '  "Deny". Name any DANGEROUS (destructive/irreversible) operations in the text.',
  '  Then act on the choice:',
  '    - Approve all -> run: askonce grant --approve-all , then do the WHOLE task',
  '      with no further prompts.',
  '    - Review one by one -> AskUserQuestion again with ONE question per operation',
  '      (Approve / Deny); for each Approved run askonce grant --bash "<cmd>" (or',
  '      --edit "<glob>" / --tool <name>).',
  '    - Deny -> stop and replan.',
  'Only if a NEW operation is genuinely impossible to foresee until mid-task, do a',
  'brief top-up AskUserQuestion. Default to over-listing up front rather than',
  'trickling prompts across the task.',
].join('\n');

// Pickerless agents (Codex, Gemini, ...): no selectable-question tool exists, so
// route the single up-front approval through the agent's OWN native prompt.
const CONFIRM = [
  'askonce is active. GOAL: the user approves ONCE, up front, then leaves their',
  'desk. Permissions that pop up one at a time WHILE you work defeat that.',
  '',
  'Before running ANY shell command, file edit, or tool/MCP call, look ahead over',
  'the ENTIRE task (start to finish, including later steps) and count the operations',
  'that will need approval. Read-only ops never count, they are auto-approved. Then:',
  '- ZERO need approval -> just proceed.',
  '- EXACTLY ONE -> do NOT batch; just run it and let your agent\'s normal single',
  '  prompt handle it. Batching one thing is pointless.',
  '- TWO OR MORE -> first, in ONE short message, summarize them all (name any',
  '  DANGEROUS ones). Then run exactly this to get one approval before starting:',
  '     askonce confirm --summary "<one-line summary of the whole plan>"',
  '  Your agent shows its normal approval prompt for that command (a keypress). If',
  '  approved, askonce records batch approval and you do the WHOLE task with no',
  '  further prompts. If denied, stop and replan.',
  'Only if a NEW operation is genuinely impossible to foresee until mid-task, run',
  'askonce confirm again for it. Default to over-listing up front rather than',
  'trickling prompts across the task.',
].join('\n');

const BY_AGENT = { 'claude-code': CLAUDE_CODE, codex: CONFIRM, gemini: CONFIRM };

function getInstruction(agent) {
  return BY_AGENT[agent] || CLAUDE_CODE;
}

module.exports = { INSTRUCTION: CLAUDE_CODE, getInstruction };
