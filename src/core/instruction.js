'use strict';
/**
 * Per-turn directives injected into the model's context by each agent's
 * UserPromptSubmit hook. Each agent gets the directive that matches ITS native
 * way of asking the user:
 *   - claude-code: the AskUserQuestion picker (arrow-key selectable prompt).
 *   - codex:       a single `askonce confirm` command that surfaces Codex's own
 *                  native approval prompt (keypress), since Codex has no picker.
 */

// Claude Code: use the native selectable picker.
const CLAUDE_CODE = [
  'askonce is active (batch-permission mode).',
  'Before acting on this request:',
  '1. Determine every shell command, file edit, and tool/MCP call you will need.',
  '2. Ask for approval with the AskUserQuestion tool so the user SELECTS an option',
  '   (arrow keys / click). Do NOT ask in plain text that requires typing.',
  '   First AskUserQuestion: one question whose OPTIONS (buttons) are exactly',
  '   "Approve all", "Review one by one", "Deny". Phrase the question text however',
  '   fits the task, and name any DANGEROUS (destructive/irreversible) operations in',
  '   it so they are visible before approving. Keep those three options fixed.',
  '3. Act on the choice:',
  '   - Approve all -> run: askonce grant --approve-all , then do the work with no',
  '     further prompts.',
  '   - Review one by one -> call AskUserQuestion again with ONE question per operation',
  '     (options Approve / Deny), batched into a single call so the user tabs through',
  '     them. For each Approved item run: askonce grant --bash "<cmd>" (or',
  '     --edit "<glob>" / --tool <name>). Unapproved items use the normal prompt.',
  '   - Deny -> stop and replan.',
  'Never ask about read-only operations (auto-approved). For a new unforeseen need',
  'mid-task, do a brief top-up AskUserQuestion.',
].join('\n');

// Pickerless agents (Codex, Gemini, ...): no selectable-question tool exists, so
// route the single approval through the agent's OWN native approval prompt via
// one `askonce confirm` command.
const CONFIRM = [
  'askonce is active (batch-permission mode).',
  'Before acting on this request:',
  '1. Determine every shell command, file edit, and tool/MCP call you will need.',
  '2. In ONE short message, summarize those operations grouped and readable, and',
  '   name any DANGEROUS (destructive/irreversible) ones explicitly.',
  '3. Then run exactly this one command to get approval:',
  '     askonce confirm --summary "<one-line summary of the whole plan>"',
  '   Your agent shows its normal approval prompt for that command (a keypress, no',
  '   typing). If the user approves it, askonce records batch approval and you',
  '   proceed with NO further prompts. If it is denied, stop and replan.',
  'Do not ask the user to type a free-text answer. Never ask about read-only',
  'operations. For a new unforeseen need mid-task, run askonce confirm again for',
  'just the new items.',
].join('\n');

const BY_AGENT = { 'claude-code': CLAUDE_CODE, codex: CONFIRM, gemini: CONFIRM };

function getInstruction(agent) {
  return BY_AGENT[agent] || CLAUDE_CODE;
}

// INSTRUCTION kept for backward compatibility (defaults to the Claude Code one).
module.exports = { INSTRUCTION: CLAUDE_CODE, getInstruction };
