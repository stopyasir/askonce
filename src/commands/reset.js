'use strict';
/**
 * `askonce reset`: clear the grant for the current turn.
 *
 * Called by the agent's turn-start hook (stdin carries the hook JSON, from which
 * we take cwd). Also usable manually. Stays silent in hook mode except for the
 * injected directive, so it never adds noise to the transcript.
 */
const grantStore = require('../core/grant');
const { readStdin } = require('../core/io');
const { getInstruction } = require('../core/instruction');
const { load } = require('../core/config');
const { isDisabled } = require('../core/killswitch');

// The turn-start event differs per agent: Claude Code / Codex fire
// UserPromptSubmit; Gemini fires BeforeAgent. additionalContext is the same.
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
    // Turn-start hook: reset the grant AND inject the directive for THIS agent
    // and the active mode, so the behavior applies every turn. When disabled,
    // inject nothing (askonce is inert).
    if (!args['no-context'] && !isDisabled()) {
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
