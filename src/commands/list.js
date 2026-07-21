'use strict';
/** `askonce list` - show available agent adapters and which are detected. */
const adapters = require('../adapters');
const detect = require('../core/detect');
const { color } = require('../wizard/tui');

function run() {
  const present = new Set(detect.detectAgents().map((a) => a.adapter));
  process.stdout.write('Available agent adapters:\n');
  for (const a of adapters.list()) {
    const here = present.has(a.name) ? color.green(' [detected]') : '';
    process.stdout.write(`  ${color.bold(a.name)} ${color.dim('(' + a.tier + ')')}${here}\n`);
    process.stdout.write(`    ${color.dim(a.summary)}\n`);
  }
  process.stdout.write('\nEnable everything detected, globally:  ' + color.bold('askonce enable') + '\n');
  return 0;
}

module.exports = { run };
