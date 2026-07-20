'use strict';
/** `askonce uninstall <agent> [--user|--project]` - remove an adapter's wiring. */
const adapters = require('../adapters');
const { color } = require('../wizard/tui');

function run(args) {
  const agent = args._[0];
  if (!agent) {
    process.stdout.write('Usage: askonce uninstall <agent> [--user|--project]\n');
    process.stdout.write('Agents: ' + adapters.list().map((a) => a.name).join(', ') + '\n');
    return 1;
  }
  const scope = args.user ? 'user' : (args.project ? 'project' : (args.scope || 'project'));
  try {
    const res = adapters.uninstall(agent, { scope });
    process.stdout.write((res.ok ? color.green('OK: ') : color.red('FAILED: ')) + res.message + '\n');
    return res.ok ? 0 : 1;
  } catch (e) {
    process.stdout.write(color.red('Error: ' + e.message) + '\n');
    return 1;
  }
}

module.exports = { run };
