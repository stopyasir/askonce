'use strict';
/**
 * `askonce reset`: clear the grant for the current turn.
 *
 * Called by Claude Code's UserPromptSubmit hook at the start of every turn
 * (stdin carries the hook JSON, from which we take cwd). Also usable manually.
 * Stays silent in hook mode so it never injects noise into the transcript.
 */
const grantStore = require('../core/grant');
const { readStdin } = require('../core/io');
const { INSTRUCTION } = require('../core/instruction');

function run(args) {
  let key = args.key;
  let fromHook = false;
  if (!key) {
    const raw = readStdin();
    if (raw && raw.trim().startsWith('{')) {
      try {
        const payload = JSON.parse(raw);
        key = payload.cwd;
        fromHook = true;
      } catch (e) {}
    }
  }
  key = key || process.cwd();
  grantStore.reset(key);

  if (fromHook) {
    // UserPromptSubmit hook: reset the grant AND inject the batch-permission
    // directive so the behavior applies to every turn (not just when the skill
    // happens to load). Unless the user opted out of the reminder.
    if (!args['no-context']) {
      process.stdout.write(JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'UserPromptSubmit',
          additionalContext: INSTRUCTION,
        },
      }) + '\n');
    }
  } else {
    process.stdout.write('askonce: grant cleared\n');
  }
  return 0;
}

module.exports = { run };
