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
const { getInstruction } = require('../core/instruction');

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
    // directive for THIS agent (--agent), so the behavior applies every turn.
    if (!args['no-context']) {
      process.stdout.write(JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'UserPromptSubmit',
          additionalContext: getInstruction(args.agent || 'claude-code'),
        },
      }) + '\n');
    }
  } else {
    process.stdout.write('askonce: grant cleared\n');
  }
  return 0;
}

module.exports = { run };
