'use strict';
/** Minimal terminal helpers built on stdlib readline. No dependencies. */
const readline = require('readline');

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code, s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
const color = {
  bold: (s) => c('1', s),
  dim: (s) => c('2', s),
  red: (s) => c('31', s),
  green: (s) => c('32', s),
  yellow: (s) => c('33', s),
  cyan: (s) => c('36', s),
};

/**
 * A prompter that queues input lines. This matters for piped input: readline
 * emits every 'line' as data arrives, so we buffer them and hand them out one
 * per ask(). Works identically for an interactive TTY (waits for each line).
 */
function createPrompter() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: !!process.stdin.isTTY,
  });
  const queue = [];
  const waiters = [];
  const state = { ended: false };

  rl.on('line', (line) => {
    if (waiters.length) waiters.shift()(line);
    else queue.push(line);
  });
  rl.on('close', () => {
    state.ended = true;
    while (waiters.length) waiters.shift()('');
  });

  function ask(q) {
    if (q) process.stdout.write(q);
    return new Promise((resolve) => {
      if (queue.length) return resolve(queue.shift());
      if (state.ended) return resolve('');
      waiters.push(resolve);
    });
  }

  return {
    ask,
    get ended() { return state.ended && queue.length === 0; },
    async confirm(q, def = true) {
      const hint = def ? '[Y/n]' : '[y/N]';
      const a = (await ask(`${q} ${hint} `)).trim().toLowerCase();
      if (!a) return def;
      return a === 'y' || a === 'yes';
    },
    close() { rl.close(); },
  };
}

function heading(s) {
  return '\n' + color.bold(color.cyan(s)) + '\n' + color.dim('-'.repeat(s.length)) + '\n';
}

module.exports = { color, createPrompter, heading };
