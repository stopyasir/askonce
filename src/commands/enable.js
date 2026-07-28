'use strict';
/**
 * `askonce enable [agent]` - turn askonce ON. Global by default, so it is a
 * one-time thing you can forget about.
 *
 *   askonce enable                 auto-detect installed agents + set up everything, globally
 *   askonce enable claude-code     enable one agent globally (user scope)
 *   askonce enable claude-code --project   this project only
 *   askonce enable shell-shim --no-rc      skip editing the shell profile
 *
 * Global scope means the wiring lives in your USER config (~/.claude/...), so it
 * applies to every session in every project without any per-project step.
 */
const adapters = require('../adapters');
const detect = require('../core/detect');
const shellrc = require('../core/shellrc');
const { color } = require('../wizard/tui');

function line(res) {
  return (res.ok ? color.green('  OK   ') : color.yellow('  note ')) + res.message.split('\n')[0];
}

// Wire the shim dir into the shell rc (unless --no-rc). Returns a status string.
function wireShimPath(dir, noRc) {
  if (noRc) return color.dim('  ..   PATH not modified (--no-rc). Add manually: export PATH="' + dir + ':$PATH"');
  const r = shellrc.ensurePathLine(dir);
  if (r.error) return color.yellow('  note could not edit ' + r.file + ': ' + r.error);
  return r.changed
    ? color.green('  OK   ') + 'added shim to PATH in ' + r.file + ' (open a new terminal to pick it up)'
    : color.dim('  ..   PATH already configured in ' + r.file);
}

function enableShim(out, noRc) {
  const res = adapters.install('shell-shim', {});
  if (!res.ok) { out.push(line(res)); return false; }
  out.push(color.green('  OK   ') + 'universal shim installed (' + res.linked + ' commands) in ' + res.dir);
  out.push(wireShimPath(res.dir, noRc));
  return true;
}

function run(args) {
  const out = [];
  const noRc = !!args['no-rc'];
  const scope = args.project ? 'project' : 'user'; // GLOBAL by default
  const agent = args._[0];

  // Single agent path.
  if (agent) {
    try {
      if (agent === 'shell-shim') {
        enableShim(out, noRc);
      } else {
        out.push(line(adapters.install(agent, { scope })));
      }
    } catch (e) {
      process.stdout.write(color.red('Error: ' + e.message) + '\n');
      return 1;
    }
    process.stdout.write(out.join('\n') + '\n\n' + nextSteps([agent]) + '\n');
    return 0;
  }

  // No agent: one-shot global setup of everything we can.
  process.stdout.write(color.bold('askonce: enabling globally (one-time setup)\n\n'));
  const present = detect.detectAgents().map((a) => a.adapter);
  const touched = [];

  for (const name of present) {
    if (name === 'claude-code' || name === 'codex' || name === 'gemini' || name === 'opencode') {
      try {
        const res = adapters.install(name, { scope: 'user' });
        out.push(line(res));
        if (res.ok) touched.push(name);
      } catch (e) {
        out.push(color.yellow('  note skipped ' + name + ': ' + e.message));
      }
    }
  }

  // NOTE: the universal shell shim is deliberately NOT installed here. It sits on
  // your PATH and intercepts commands in every shell (installers, your prompt,
  // even launching your agent), which is invasive and can jam a terminal. It is
  // opt-in only: run `askonce enable shell-shim` if you specifically want it.
  if (!present.length) {
    out.push(color.dim('  ..   no known agent (claude/codex/gemini/opencode) found on PATH.'));
    out.push(color.dim('       Install one, or wire an agent explicitly: askonce enable <agent>.'));
  }

  process.stdout.write(out.join('\n') + '\n\n' + nextSteps(touched) + '\n');
  return 0;
}

function nextSteps(touched) {
  const steps = [];
  if (touched.includes('claude-code')) steps.push('Restart Claude Code (or start a new session) to load the hooks.');
  if (touched.includes('opencode')) steps.push('Restart opencode to load the plugin.');
  if (touched.includes('shell-shim')) steps.push('Open a new terminal (or run: source ' + shellrc.rcPath() + ') for the shim.');
  steps.push('Verify anytime with: askonce doctor');
  return color.bold('Next:') + '\n' + steps.map((s) => '  - ' + s).join('\n');
}

module.exports = { run };
