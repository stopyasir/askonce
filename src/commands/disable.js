'use strict';
/**
 * `askonce disable [agent]` - turn askonce OFF. Mirror of enable.
 *
 *   askonce disable                remove everything askonce wired up (global)
 *   askonce disable claude-code    remove one agent's wiring
 *   askonce disable claude-code --project   from this project only
 */
const adapters = require('../adapters');
const detect = require('../core/detect');
const shellrc = require('../core/shellrc');
const { color } = require('../wizard/tui');

function line(res) {
  return (res.ok ? color.green('  OK   ') : color.yellow('  note ')) + res.message.split('\n')[0];
}

function disableShim(out) {
  const r = shellrc.removePathLine();
  if (r.changed) out.push(color.green('  OK   ') + 'removed shim PATH line from ' + r.file);
  out.push(line(adapters.uninstall('shell-shim', {})));
}

function run(args) {
  const out = [];
  const scope = args.project ? 'project' : 'user';
  const agent = args._[0];

  if (agent) {
    try {
      if (agent === 'shell-shim') disableShim(out);
      else out.push(line(adapters.uninstall(agent, { scope })));
    } catch (e) {
      process.stdout.write(color.red('Error: ' + e.message) + '\n');
      return 1;
    }
    process.stdout.write(out.join('\n') + '\n');
    return 0;
  }

  // No agent: undo everything, in both scopes for the native agents to be safe.
  process.stdout.write(color.bold('askonce: disabling everywhere\n\n'));
  for (const name of ['claude-code', 'codex', 'gemini', 'opencode']) {
    for (const sc of ['user', 'project']) {
      try {
        const res = adapters.uninstall(name, { scope: sc });
        if (res.ok && !/nothing to remove|No askonce/.test(res.message)) {
          out.push(color.green('  OK   ') + name + ' (' + sc + '): ' + res.message.split('\n')[0]);
        }
      } catch (e) { /* ignore */ }
    }
  }
  disableShim(out);
  if (!out.length) out.push(color.dim('  ..   nothing was enabled.'));
  process.stdout.write(out.join('\n') + '\n\nRestart Claude Code / open a new terminal to finish.\n');
  return 0;
}

module.exports = { run };
