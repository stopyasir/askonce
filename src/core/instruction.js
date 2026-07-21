'use strict';
/**
 * The per-turn directive injected into the model's context by the
 * UserPromptSubmit hook. This is what turns "yes/yes/yes" into "ask once".
 * Kept short on purpose: it is prepended to every turn.
 */
const INSTRUCTION = [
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

module.exports = { INSTRUCTION };
