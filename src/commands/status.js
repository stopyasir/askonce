'use strict';
/** `askonce status`: human-readable view of config + the active grant. */
const { load } = require('../core/config');
const { configFile } = require('../core/paths');
const grantStore = require('../core/grant');

function run(args) {
  if (require('../core/killswitch').isDisabled()) {
    process.stdout.write('askonce is DISABLED globally (run: askonce --enable to turn it back on).\n\n');
  }
  const config = load();
  const key = args.key || process.cwd();
  const grant = grantStore.read(key);
  const lines = [];
  lines.push('askonce status');
  lines.push('  config:          ' + configFile());
  lines.push('  danger commands: ' + (config.danger.commandPatterns || []).length + ' pattern(s)');
  lines.push('  protected paths: ' + (config.danger.protectedPaths || []).length + ' glob(s)');
  lines.push('  auto-allow read: ' + (config.settings.autoApproveReadonly ? 'yes' : 'no'));
  lines.push('  turn key:        ' + key);
  if (!grant) {
    lines.push('  active grant:    none (a fresh batch prompt will be shown)');
  } else if (grant.approveAll) {
    lines.push('  active grant:    APPROVE-ALL for this turn');
  } else {
    lines.push('  active grant:    ' + (grant.entries || []).length + ' operation(s) approved');
  }
  process.stdout.write(lines.join('\n') + '\n');
  return 0;
}

module.exports = { run };
