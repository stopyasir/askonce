'use strict';
/**
 * `askonce mode [default|danger-only]` - view or set the behavior mode.
 *
 *   default      nudge the model to collect approvals and ask once up front.
 *   danger-only  auto-approve everything; prompt ONLY when an operation is on
 *                the danger list. Deterministic (no model cooperation needed):
 *                walk away, get interrupted only for something destructive.
 */
const { load, save } = require('../core/config');
const { color } = require('../wizard/tui');

const MODES = ['default', 'enforce', 'danger-only'];

function run(args) {
  const val = (args._[0] || '').toLowerCase();
  const cfg = load();

  if (!val) {
    process.stdout.write('askonce mode: ' + color.bold(cfg.settings.mode || 'default') + '\n\n');
    process.stdout.write('  default      nudge the model to approve once up front (best-effort)\n');
    process.stdout.write('  enforce      BLOCK actions until you approve a batch (deterministic)\n');
    process.stdout.write('  danger-only  auto-approve everything; prompt ONLY on dangerous ops\n\n');
    process.stdout.write('Set with: askonce mode <name>\n');
    return 0;
  }

  if (!MODES.includes(val)) {
    process.stdout.write(color.red(`Unknown mode "${val}". Choose one of: ${MODES.join(', ')}`) + '\n');
    return 1;
  }

  cfg.settings.mode = val;
  save(cfg);
  process.stdout.write(color.green(`askonce mode is now: ${val}`) + '\n');
  if (val === 'danger-only') {
    process.stdout.write(color.dim('Agents run freely; you are prompted only for dangerous operations.\n'));
    process.stdout.write(color.dim('Restart your agent for it to take effect.\n'));
  }
  return 0;
}

module.exports = { run };
