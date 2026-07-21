'use strict';
/**
 * `askonce enforce on|off` - toggle the opt-in blocking gate.
 *
 * When ON, the PreToolUse hook DENIES any un-approved action until the user
 * approves a batch via `askonce confirm`. This makes "approve once" reliable
 * (it does not depend on the model volunteering the batch), at the cost of a
 * hard stop on the first action and approval via the native prompt rather than
 * the picker. When OFF (default), askonce only nudges.
 */
const { load, save } = require('../core/config');
const { color } = require('../wizard/tui');

function run(args) {
  const val = (args._[0] || '').toLowerCase();
  const cfg = load();

  if (val !== 'on' && val !== 'off') {
    process.stdout.write(`askonce enforce is currently ${cfg.settings.enforce ? color.bold('ON') : 'off'}.\n`);
    process.stdout.write('Usage: askonce enforce on | off\n');
    return 0;
  }

  cfg.settings.enforce = val === 'on';
  save(cfg);

  if (cfg.settings.enforce) {
    process.stdout.write(color.green('askonce enforce mode is now ON.\n'));
    process.stdout.write(color.dim('Agents are blocked until you approve a batch. The agent will run\n'));
    process.stdout.write(color.dim('`askonce confirm` and you approve once via the native prompt.\n'));
    process.stdout.write(color.dim('Restart your agent for it to take effect. Turn off with: askonce enforce off\n'));
  } else {
    process.stdout.write(color.yellow('askonce enforce mode is now OFF') + ' (back to best-effort nudge).\n');
  }
  return 0;
}

module.exports = { run };
