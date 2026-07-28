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
  confirm: () => require('../src/commands/confirm'),
  reset: () => require('../src/commands/reset'),
  status: () => require('../src/commands/status'),
  setup: () => require('../src/commands/setup'),
  enable: () => require('../src/commands/enable'),
  disable: () => require('../src/commands/disable'),
  mode: () => require('../src/commands/mode'),
  enforce: () => require('../src/commands/enforce'), // alias: sets mode enforce/default
  install: () => require('../src/commands/enable'), // alias for enable
  uninstall: () => require('../src/commands/disable'), // alias for disable
  doctor: () => require('../src/commands/doctor'),
  list: () => require('../src/commands/list'),
};

function version() {
  try { return require('../package.json').version; } catch (e) { return '0.0.0'; }
}

function help() {
  process.stdout.write(`askonce v${version()}: assess, ask once, then stop the yes/yes/yes.

Usage: askonce <command> [options]

Commands:
  enable [agent]        Turn askonce ON, GLOBALLY by default (one-time setup).
                          No agent = auto-detect your agents and set up everything.
  disable [agent]       Turn askonce OFF (undo enable).
  mode [name]           View/set behavior mode: default | enforce | danger-only
                          default     = nudge the model to approve once up front
                          enforce     = BLOCK actions until you approve a batch
                          danger-only = auto-approve all; prompt ONLY on dangerous ops
  enforce on|off        Shortcut for: mode enforce | mode default
  --disable / --enable  GLOBAL KILL SWITCH: turn askonce completely off / on
                          everywhere, instantly (no restart). Use if it ever
                          gets in your way.
  setup                 Interactive wizard: review/edit the danger list.
  doctor [agent]        Verify config + wiring.
  status                Show config + the current turn's grant.
  list                  List available agent adapters (marks detected ones).

  (install/uninstall still work as aliases for enable/disable.)

Engine commands (usually invoked by hooks/shims, not by hand):
  check                 Decide allow/ask/deny for a tool call (reads hook JSON on stdin)
  grant                 Record an approval for the current turn
                          --approve-all | --bash "<cmd>" [--prefix] | --edit "<glob>" | --tool <name>
  confirm               Approval gate (records batch approval when approved via native prompt)
  reset                 Clear the current turn's grant

Options:
  --project             Wire this project only (default is --user, i.e. global)
  --no-rc               With enable: do not edit your shell profile for the shim
  -h, --help            Show this help
  -v, --version         Show version

Docs & source: https://github.com/stopyasir/askonce
`);
}

// Commands invoked by hooks/shims. On error these must FAIL OPEN and SILENT
// (produce no stdout, exit 0) so a bug in askonce can never break the agent:
// no output means "fall through to the normal permission prompt".
const ENGINE = new Set(['check', 'reset']);

function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0];

  if (!cmd || cmd === '-h' || cmd === '--help' || cmd === 'help') { help(); return 0; }
  if (cmd === '-v' || cmd === '--version' || cmd === 'version') { process.stdout.write(version() + '\n'); return 0; }

  // Global kill switch. Instant, no restart: the hooks read this every call and
  // the shim checks the flag file before doing anything.
  if (cmd === '--disable' || cmd === 'off') {
    const p = require('../src/core/killswitch').disable();
    process.stdout.write('askonce is now DISABLED everywhere.\n');
    process.stdout.write('The hooks go inert (your agent behaves as if askonce is not installed) and the\n');
    process.stdout.write('shell shim passes every command straight through. No restart needed.\n');
    process.stdout.write('Re-enable any time with: askonce --enable   (flag: ' + p + ')\n');
    return 0;
  }
  if (cmd === '--enable' || cmd === 'on') {
    require('../src/core/killswitch').enable();
    process.stdout.write('askonce re-enabled.\n');
    return 0;
  }

  const loader = COMMANDS[cmd];
  if (!loader) {
    process.stderr.write(`askonce: unknown command "${cmd}". Run "askonce --help" for usage.\n`);
    return 1;
  }

  // Soft Node-version note (interactive commands only, to stderr so hook
  // output is never polluted).
  const major = parseInt((process.versions.node || '0').split('.')[0], 10);
  if (!ENGINE.has(cmd) && major && major < 16) {
    process.stderr.write(`askonce: warning: Node ${process.versions.node} is old; Node 18+ is recommended.\n`);
  }

  // Make sure a config file exists for anything that isn't a pure engine call.
  if (!ENGINE.has(cmd)) {
    try { ensure(); } catch (e) {
      process.stderr.write(`askonce: could not create config (${e.message}); continuing with defaults.\n`);
    }
  }

  const args = parseArgs(argv.slice(1));
  const mod = loader();
  // May return a number (sync commands) or a Promise (interactive setup).
  return mod.run(args);
}

// Turn any unexpected error into a clean message. Engine commands fail open.
function fail(cmd, e) {
  if (ENGINE.has(cmd)) {
    if (process.env.ASKONCE_DEBUG) {
      process.stderr.write(`askonce(${cmd}) internal error: ${(e && e.stack) || e}\n`);
    }
    process.exit(0); // fail open: no decision emitted -> normal prompt
  }
  process.stderr.write('askonce: ' + ((e && e.message) ? e.message : String(e)) + '\n');
  if (process.env.ASKONCE_DEBUG && e && e.stack) process.stderr.write(e.stack + '\n');
  process.exit(1);
}

const cmd0 = process.argv[2];
try {
  const result = main();
  if (result && typeof result.then === 'function') {
    result.then((rc) => process.exit(rc || 0)).catch((e) => fail(cmd0, e));
  } else {
    process.exit(result || 0);
  }
} catch (e) {
  fail(cmd0, e);
}
