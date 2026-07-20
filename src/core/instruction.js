'use strict';
/**
 * The per-turn directive injected into the model's context by the
 * UserPromptSubmit hook. This is what turns "yes/yes/yes" into "ask once".
 * Kept short on purpose: it is prepended to every turn.
 */
const INSTRUCTION = [
  'askonce is active (batch-permission mode).',
  'Before acting on this request:',
  '1. Work out every shell command, file edit, and tool/MCP call you expect to need.',
  '2. Present ONE consolidated list of them, grouped and readable. Flag any DANGEROUS',
  '   items (destructive/irreversible) clearly. Do NOT list trivial read-only steps.',
  '3. Ask exactly once: "Approve all / Review one-by-one / Deny".',
  '   - Approve all  -> run: askonce grant --approve-all   (then proceed, no more prompts)',
  '   - Review       -> go item by item; for each yes run: askonce grant --bash "<cmd>"',
  '                     (or --edit "<glob>" / --tool <name>); the rest use normal prompts.',
  '   - Deny         -> stop and replan.',
  'If a genuinely new, unforeseen need appears mid-task, do a brief top-up batch ask.',
  'Read-only operations are auto-approved; never ask about those.',
].join('\n');

module.exports = { INSTRUCTION };
