#!/usr/bin/env node
'use strict';
/**
 * askonce: one permission prompt instead of endless yes/yes/yes.
 *
 * Dispatches subcommands. Kept thin: each subcommand lives in src/commands/.
 */
const { parseArgs } = require('../src/core/io');
const { ensure } = require('../src/core/config');

const COMMANDS = {
  check: () => require('../src/commands/check'),
  grant: () => require('../src/commands/grant'),
  reset: () => require('../src/commands/reset'),
  status: () => require('../src/commands/status'),
  setup: () => require('../src/commands/setup'),
  install: () => require('../src/commands/install'),
  uninstall: () => require('../src/commands/uninstall'),
  doctor: () => require('../src/commands/doctor'),
  list: () => require('../src/commands/install'), // list == install with no agent
};

function version() {
  try { return require('../package.json').version; } catch (e) { return '0.0.0'; }
}

function help() {
  process.stdout.write(`askonce v${version()}: assess, ask once, then stop the yes/yes/yes.

Usage: askonce <command> [options]

Commands:
  setup                 Interactive wizard: review/edit the danger list, install adapters
  install <agent>       Wire up an agent (claude-code, shell-shim, opencode, aider, ...)
  uninstall <agent>     Remove an agent's wiring (run before uninstalling the CLI)
  doctor [agent]        Verify config + adapter wiring
  status                Show config + the current turn's grant
  list                  List available agent adapters

Engine commands (usually invoked by hooks/shims, not by hand):
  check                 Decide allow/ask for a tool call (reads hook JSON on stdin)
  grant                 Record an approval for the current turn
                          --approve-all | --bash "<cmd>" [--prefix] | --edit "<glob>" | --tool <name>
  reset                 Clear the current turn's grant

Options:
  --user | --project    Install scope (default: project)
  -h, --help            Show this help
  -v, --version         Show version

Docs & source: https://github.com/  (set your repo URL)
`);
}

function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0];

  if (!cmd || cmd === '-h' || cmd === '--help' || cmd === 'help') { help(); return 0; }
  if (cmd === '-v' || cmd === '--version' || cmd === 'version') { process.stdout.write(version() + '\n'); return 0; }

  const loader = COMMANDS[cmd];
  if (!loader) {
    process.stderr.write(`askonce: unknown command "${cmd}"\n`);
    help();
    return 1;
  }

  // Make sure a config file exists for anything that isn't a pure engine call.
  if (cmd !== 'check' && cmd !== 'reset') {
    try { ensure(); } catch (e) {}
  }

  const args = parseArgs(argv.slice(1));
  const mod = loader();
  // May return a number (sync commands) or a Promise (interactive setup).
  return mod.run(args);
}

// setup returns a promise (interactive); handle both sync and async.
const result = main();
if (result && typeof result.then === 'function') {
  result.then((rc) => process.exit(rc || 0)).catch((e) => {
    process.stderr.write('askonce: ' + (e && e.stack ? e.stack : e) + '\n');
    process.exit(1);
  });
} else {
  process.exit(result || 0);
}
