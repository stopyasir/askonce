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
const { load } = require('../core/config');

// The turn-start event differs per agent: Claude Code / Codex fire
// UserPromptSubmit; Gemini fires BeforeAgent. The additionalContext field name
// is the same across all three.
function eventNameFor(agent) {
  return agent === 'gemini' ? 'BeforeAgent' : 'UserPromptSubmit';
}

function run(args) {
  if (args.log) process.env.ASKONCE_LOG = args.log; // bake-in debug target
  const agent = args.agent || 'claude-code';
  const rawStdin = readStdin();
  let key = args.key;
  let fromHook = false;
  if (!key && rawStdin && rawStdin.trim().startsWith('{')) {
    try {
      key = JSON.parse(rawStdin).cwd;
      fromHook = true;
    } catch (e) {}
  }
  key = key || process.cwd();
  grantStore.reset(key);
  require('../core/debuglog').log({ event: 'reset', agent, fromHook, raw: rawStdin });

  if (fromHook) {
    // Turn-start hook: reset the grant AND inject the batch-permission directive
    // for THIS agent, so the behavior applies every turn.
    if (!args['no-context']) {
      let mode = 'default';
      try { mode = load().settings.mode || 'default'; } catch (e) {}
      process.stdout.write(JSON.stringify({
        hookSpecificOutput: {
          hookEventName: eventNameFor(agent),
          additionalContext: getInstruction(agent, mode),
        },
      }) + '\n');
    }
  } else {
    process.stdout.write('askonce: grant cleared\n');
  }
  return 0;
}

module.exports = { run };
