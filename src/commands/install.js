'use strict';
/** `askonce install <agent> [--user|--project] [--commands rm,git,...]` */
const adapters = require('../adapters');
const { asArray } = require('../core/io');
const { color } = require('../wizard/tui');

function run(args) {
  const agent = args._[0];
  if (!agent) {
    process.stdout.write('Usage: askonce install <agent>\n\nAvailable agents:\n');
    for (const a of adapters.list()) {
      process.stdout.write(`  ${a.name}  ${color.dim('(' + a.tier + ')')}\n    ${a.summary}\n`);
    }
    return 1;
  }
  const scope = args.user ? 'user' : (args.project ? 'project' : (args.scope || 'project'));
  const commands = args.commands ? String(asArray(args.commands).join(',')).split(',').map((s) => s.trim()).filter(Boolean) : undefined;
  try {
    const res = adapters.install(agent, { scope, commands });
    process.stdout.write((res.ok ? color.green('OK: ') : color.red('FAILED: ')) + res.message + '\n');
    return res.ok ? 0 : 1;
  } catch (e) {
    process.stdout.write(color.red('Error: ' + e.message) + '\n');
    return 1;
  }
}

module.exports = { run };
