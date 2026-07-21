'use strict';
/** `askonce doctor [agent]`: verify config + adapter wiring. */
const adapters = require('../adapters');
const { load } = require('../core/config');
const { configFile } = require('../core/paths');
const { color, heading } = require('../wizard/tui');

function printResult(name, res) {
  const tag = res.ok ? color.green('OK ') : color.yellow('CHECK ');
  process.stdout.write(`${tag}${color.bold(name)}\n  ${res.message}\n`);
}

function run(args) {
  const agent = args._[0];
  process.stdout.write(heading('askonce doctor'));

  const cfg = load();
  process.stdout.write(`config: ${configFile()} ` +
    `(${(cfg.danger.commandPatterns || []).length} danger patterns)\n`);

  if (agent) {
    // Default to user scope to match `enable` (which is global by default).
    try { printResult(agent, adapters.doctor(agent, { scope: args.project ? 'project' : 'user' })); }
    catch (e) { process.stdout.write(color.red('Error: ' + e.message) + '\n'); return 1; }
    return 0;
  }

  // Default: check the two first-class adapters in both scopes that matter.
  printResult('claude-code (project)', adapters.doctor('claude-code', { scope: 'project' }));
  printResult('claude-code (user)', adapters.doctor('claude-code', { scope: 'user' }));
  printResult('shell-shim', adapters.doctor('shell-shim', {}));
  return 0;
}

module.exports = { run };
