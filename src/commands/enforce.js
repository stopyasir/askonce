'use strict';
/**
 * `askonce enforce on|off` - convenience shortcut for `askonce mode enforce`
 * and `askonce mode default`. Enforce mode makes the batch approval a hard gate
 * (the hook blocks any un-approved action until the user approves via
 * `askonce confirm`), instead of a best-effort nudge.
 */
const { load, save } = require('../core/config');
const { color } = require('../wizard/tui');

function run(args) {
  const val = (args._[0] || '').toLowerCase();
  const cfg = load();

  if (val !== 'on' && val !== 'off') {
    const on = cfg.settings.mode === 'enforce';
    process.stdout.write(`askonce enforce is currently ${on ? color.bold('ON') : 'off'} (mode=${cfg.settings.mode || 'default'}).\n`);
    process.stdout.write('Usage: askonce enforce on | off\n');
    return 0;
  }

  cfg.settings.mode = val === 'on' ? 'enforce' : 'default';
  save(cfg);

  if (cfg.settings.mode === 'enforce') {
    process.stdout.write(color.green('askonce enforce mode is now ON.\n'));
    process.stdout.write(color.dim('Agents are blocked until you approve a batch. The agent will run\n'));
    process.stdout.write(color.dim('`askonce confirm` and you approve once via the native prompt.\n'));
    process.stdout.write(color.dim('Restart your agent for it to take effect. Turn off with: askonce enforce off\n'));
  } else {
    process.stdout.write(color.yellow('askonce enforce mode is now OFF') + ' (mode=default, best-effort nudge).\n');
  }
  return 0;
}

module.exports = { run };
