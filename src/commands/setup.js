'use strict';
/**
 * `askonce setup`: interactive wizard to review/edit the danger list and
 * settings, then optionally wire up an agent.
 *
 * Keeps state in a working copy of the config and only writes on save, so
 * quitting never leaves a half-edited file. Designed to be legible: it always
 * shows the current list before asking you to change it.
 */
const { load, save, defaults } = require('../core/config');
const { color, createPrompter, heading } = require('../wizard/tui');
const adapters = require('../adapters');

function printCommands(cfg) {
  process.stdout.write(heading('Dangerous command patterns'));
  const list = cfg.danger.commandPatterns || [];
  if (!list.length) { process.stdout.write(color.dim('  (none)\n')); return; }
  list.forEach((p, i) => {
    process.stdout.write(`  ${color.bold(String(i + 1))}. ${p.label}\n`);
    process.stdout.write(`     ${color.dim(p.re)}\n`);
  });
}

function printPaths(cfg) {
  process.stdout.write(heading('Protected paths (writing here is flagged)'));
  const list = cfg.danger.protectedPaths || [];
  if (!list.length) { process.stdout.write(color.dim('  (none)\n')); return; }
  list.forEach((g, i) => process.stdout.write(`  ${color.bold(String(i + 1))}. ${g}\n`));
}

function menu() {
  return [
    'View dangerous command patterns',
    'Add a dangerous command pattern',
    'Remove a dangerous command pattern',
    'View protected paths',
    'Add a protected path',
    'Remove a protected path',
    'Toggle auto-approve for read-only operations',
    'Toggle secret/path protection',
    'Reset danger list to defaults',
    'Set up an agent (install adapter)',
    'Save and exit',
  ];
}

async function run() {
  const cfg = load();
  const p = createPrompter();

  process.stdout.write(color.bold('\n  askonce setup\n'));
  process.stdout.write(color.dim('  Review what counts as "dangerous". These are the operations askonce\n'));
  process.stdout.write(color.dim('  will flag in the one-time batch prompt. Everything here is yours to edit.\n'));

  let dirty = false;
  for (;;) {
    process.stdout.write(heading('Menu'));
    menu().forEach((m, i) => process.stdout.write(`  ${color.bold(String(i + 1))}. ${m}\n`));
    process.stdout.write(color.dim('  (q to quit without saving)\n'));
    const choice = (await p.ask('\n  Choose: ')).trim().toLowerCase();

    if (choice === 'q') {
      if (dirty && !(await p.confirm('  Discard unsaved changes?', false))) continue;
      process.stdout.write(color.yellow('  Exited without saving.\n'));
      break;
    }

    const n = parseInt(choice, 10);
    if (n === 1) {
      printCommands(cfg);
    } else if (n === 2) {
      const label = (await p.ask('  Short label (what is it?): ')).trim();
      const re = (await p.ask('  Regex to match the command: ')).trim();
      if (label && re) {
        try {
          new RegExp(re, 'i');
          cfg.danger.commandPatterns.push({ label, re });
          dirty = true;
          process.stdout.write(color.green('  Added.\n'));
        } catch (e) {
          process.stdout.write(color.red('  That is not a valid regex; not added.\n'));
        }
      }
    } else if (n === 3) {
      printCommands(cfg);
      const idx = parseInt((await p.ask('  Remove which number? ')).trim(), 10);
      if (idx >= 1 && idx <= cfg.danger.commandPatterns.length) {
        const [removed] = cfg.danger.commandPatterns.splice(idx - 1, 1);
        dirty = true;
        process.stdout.write(color.green(`  Removed "${removed.label}".\n`));
      }
    } else if (n === 4) {
      printPaths(cfg);
    } else if (n === 5) {
      const g = (await p.ask('  Glob to protect (e.g. **/*.pem): ')).trim();
      if (g) { cfg.danger.protectedPaths.push(g); dirty = true; process.stdout.write(color.green('  Added.\n')); }
    } else if (n === 6) {
      printPaths(cfg);
      const idx = parseInt((await p.ask('  Remove which number? ')).trim(), 10);
      if (idx >= 1 && idx <= cfg.danger.protectedPaths.length) {
        const [removed] = cfg.danger.protectedPaths.splice(idx - 1, 1);
        dirty = true;
        process.stdout.write(color.green(`  Removed "${removed}".\n`));
      }
    } else if (n === 7) {
      cfg.settings.autoApproveReadonly = !cfg.settings.autoApproveReadonly;
      dirty = true;
      process.stdout.write(`  Auto-approve read-only is now ${color.bold(cfg.settings.autoApproveReadonly ? 'ON' : 'OFF')}.\n`);
    } else if (n === 8) {
      cfg.settings.protectSecrets = !cfg.settings.protectSecrets;
      dirty = true;
      process.stdout.write(`  Secret/path protection is now ${color.bold(cfg.settings.protectSecrets ? 'ON' : 'OFF')}.\n`);
    } else if (n === 9) {
      if (await p.confirm('  Reset the danger list to shipped defaults?', false)) {
        const d = defaults();
        cfg.danger = d.danger;
        dirty = true;
        process.stdout.write(color.green('  Reset to defaults.\n'));
      }
    } else if (n === 10) {
      await chooseAndInstall(p);
    } else if (n === 11) {
      save(cfg);
      process.stdout.write(color.green('  Saved.\n'));
      break;
    } else {
      process.stdout.write(color.red('  Unknown choice.\n'));
    }

    // Guard against an exhausted stdin (piped input) looping forever.
    // Ending input without choosing "Save" (11) or "quit" (q) does NOT save,
    // matching the least-surprising interpretation of Ctrl-D / EOF.
    if (choice === '' && p.ended) {
      if (dirty) process.stdout.write(color.yellow('  Input ended; unsaved changes discarded (choose 11 to save).\n'));
      break;
    }
  }

  p.close();
  return 0;
}

async function chooseAndInstall(p) {
  process.stdout.write(heading('Available agent adapters'));
  const list = adapters.list();
  list.forEach((a, i) => {
    process.stdout.write(`  ${color.bold(String(i + 1))}. ${a.name} ${color.dim('(' + a.tier + ')')}\n`);
    process.stdout.write(`     ${color.dim(a.summary)}\n`);
  });
  const idx = parseInt((await p.ask('\n  Install which? (number, or blank to cancel) ')).trim(), 10);
  if (idx >= 1 && idx <= list.length) {
    const adapter = list[idx - 1];
    const scope = adapter.name === 'claude-code'
      ? ((await p.confirm('  Install for this project only? (No = user-global)', true)) ? 'project' : 'user')
      : 'user';
    try {
      const res = adapters.install(adapter.name, { scope });
      process.stdout.write(color.green('  ' + res.message + '\n'));
    } catch (e) {
      process.stdout.write(color.red('  Install failed: ' + e.message + '\n'));
    }
  }
}

module.exports = { run };
