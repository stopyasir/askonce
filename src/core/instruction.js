'use strict';
/**
 * Per-turn directives injected into the model's context by each agent's
 * turn-start hook. Each agent gets the directive matching ITS native way of
 * asking. These are strong nudges, not enforcement: the hooks guarantee gating
 * and auto-approval, but presenting the up-front approval depends on the model
 * following this text (except in enforce/danger-only modes, which the hook
 * enforces directly).
 *
 * The overriding goal: front-load EVERY approval to the start of the task so the
 * user approves once and can walk away.
 */

// Claude Code (default mode): use the native selectable picker (AskUserQuestion).
const CLAUDE_CODE = [
  'askonce is active. GOAL: the user approves ONCE, at the very START, then leaves',
  'their desk. Any approval that surfaces LATER (after some work) chains them to',
  'the desk, even if it is the only one. So front-load approvals to the start.',
  '',
  'Before running ANY shell command, file edit, or tool/MCP call, look ahead over',
  'the ENTIRE task (start to finish) and find every operation that will need',
  'approval AND where in the task it falls. Read-only ops (Read, Grep, Glob, LS,',
  'search) never count, they are auto-approved. Then:',
  '- NONE need approval -> just proceed.',
  '- EXACTLY ONE, and it is literally your FIRST action (nothing happens before it)',
  '  -> just run it; Claude\'s normal prompt is already at the start, so a picker',
  '  adds nothing.',
  '- OTHERWISE (two or more need approval, OR even a SINGLE one that comes only',
  '  after earlier reading/exploring/steps) -> you MUST present ONE up-front',
  '  approval NOW, before doing ANY work, using the AskUserQuestion tool (a',
  '  SELECTABLE prompt, never plain text). One question, options exactly',
  '  "Approve all", "Review one by one", "Deny". Name any DANGEROUS',
  '  (destructive/irreversible) operations in the text. On the choice:',
  '    - Approve all -> run: askonce grant --approve-all , then do the WHOLE task',
  '      with no further prompts.',
  '    - Review one by one -> AskUserQuestion again with ONE question per operation',
  '      (Approve / Deny); for each Approved run askonce grant --bash "<cmd>" (or',
  '      --edit "<glob>" / --tool <name>).',
  '    - Deny -> stop and replan.',
  'Only if a NEW operation is genuinely impossible to foresee until mid-task, do a',
  'brief top-up AskUserQuestion. When unsure, front-load rather than trickle.',
].join('\n');

// Pickerless agents (Codex, Gemini, ...) AND enforce mode: route the single
// up-front approval through the agent's OWN native prompt via `askonce confirm`.
const CONFIRM = [
  'askonce is active. GOAL: the user approves ONCE, at the very START, then leaves',
  'their desk. Any approval that surfaces LATER (after some work) chains them to',
  'the desk, even if it is the only one. So front-load approvals to the start.',
  '',
  'Before running ANY shell command, file edit, or tool/MCP call, look ahead over',
  'the ENTIRE task and find every operation that will need approval AND where it',
  'falls. Read-only ops never count, they are auto-approved. Then:',
  '- NONE need approval -> just proceed.',
  '- EXACTLY ONE, and it is literally your FIRST action -> just run it; your',
  '  agent\'s normal prompt is already at the start.',
  '- OTHERWISE (two or more, OR even a SINGLE one that comes only after earlier',
  '  work) -> first, in ONE short message, summarize them all (name any DANGEROUS',
  '  ones), then run exactly this before doing ANY work:',
  '     askonce confirm --summary "<one-line summary of the whole plan>"',
  '  Your agent shows its normal approval prompt for that command (a keypress). If',
  '  approved, askonce records batch approval and you do the WHOLE task with no',
  '  further prompts. If denied, stop and replan.',
  'Only if a NEW operation is genuinely impossible to foresee until mid-task, run',
  'askonce confirm again. When unsure, front-load rather than trickle.',
].join('\n');

// danger-only mode: nothing to do up front; the hook auto-approves safe ops and
// prompts only for dangerous ones, so tell the model to just work.
const DANGER_ONLY = [
  'askonce is active in danger-only mode.',
  'Safe operations run automatically, NEVER ask about them. ONLY DANGEROUS',
  '(destructive/irreversible) operations need approval, e.g. rm -rf, git push',
  '--force, deleting files, overwriting or writing secret files, dropping data.',
  '',
  'Approve the dangerous ones with the SAME AskUserQuestion picker you normally',
  'use, just limited to the dangerous operations:',
  '1. Look ahead for the operations that are dangerous. If there are none, do the',
  '   whole task with no prompts at all.',
  '2. If there are any, present ONE AskUserQuestion (a SELECTABLE prompt, never',
  '   plain text) listing the dangerous operations, options exactly "Approve all",',
  '   "Review one by one", "Deny".',
  '   - Approve all -> run: askonce grant --approve-all , then proceed.',
  '   - Review one by one -> AskUserQuestion again, one question per dangerous op',
  '     (Approve / Deny); for each Approved run askonce grant --bash "<cmd>" (or',
  '     --edit "<glob>" / --tool <name>).',
  '   - Deny -> skip those operations.',
  'Do all the safe work without asking; only dangerous operations go through the picker.',
].join('\n');

const BY_AGENT = { 'claude-code': CLAUDE_CODE, codex: CONFIRM, gemini: CONFIRM };

// mode overrides the per-agent directive:
//   danger-only -> "just proceed"
//   enforce     -> confirm gate (for every agent, since the picker's grant does
//                  not count under enforce)
//   default     -> per-agent directive
function getInstruction(agent, mode) {
  if (mode === 'danger-only') return DANGER_ONLY;
  if (mode === 'enforce') return CONFIRM;
  return BY_AGENT[agent] || CLAUDE_CODE;
}

module.exports = { INSTRUCTION: CLAUDE_CODE, getInstruction, DANGER_ONLY };
