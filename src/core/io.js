'use strict';
/** Tiny stdlib helpers: arg parsing + synchronous stdin read. No deps. */
const fs = require('fs');

// Parse argv into { _: positionals[], and flags }. Repeated flags collect into
// arrays. `--flag` with no following value (or followed by another --flag) is
// treated as boolean true.
function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      let val;
      if (next === undefined || next.startsWith('--')) {
        val = true;
      } else {
        val = next;
        i++;
      }
      if (key in out) {
        out[key] = Array.isArray(out[key]) ? out[key].concat(val) : [out[key], val];
      } else {
        out[key] = val;
      }
    } else {
      out._.push(a);
    }
  }
  return out;
}

// Coerce a possibly-repeated flag into an array.
function asArray(v) {
  if (v === undefined) return [];
  return Array.isArray(v) ? v : [v];
}

// Read stdin synchronously if any is piped in; '' otherwise.
function readStdin() {
  try {
    if (process.stdin.isTTY) return '';
    return fs.readFileSync(0, 'utf8');
  } catch (e) {
    return '';
  }
}

module.exports = { parseArgs, asArray, readStdin };
