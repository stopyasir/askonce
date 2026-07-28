'use strict';
/**
 * Global kill switch. When the flag file exists, askonce is OFF: the hooks go
 * inert (the agent behaves as if askonce were not installed) and the shell shim
 * passes every command straight through. This is the instant, no-restart escape
 * hatch: `askonce --disable` creates the flag, `askonce --enable` removes it.
 *
 * The flag is a single file so the shell shim can check it with a plain `[ -f ]`
 * test (no Node startup) before doing anything.
 */
const fs = require('fs');
const path = require('path');
const { stateDir } = require('./paths');

function flagPath() {
  return path.join(stateDir(), 'disabled');
}

function isDisabled() {
  try { return fs.existsSync(flagPath()); } catch (e) { return false; }
}

function disable() {
  const p = flagPath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, 'askonce is disabled. Run `askonce --enable` (or delete this file) to turn it back on.\n');
  return p;
}

function enable() {
  try { fs.unlinkSync(flagPath()); return true; } catch (e) { return false; }
}

module.exports = { flagPath, isDisabled, disable, enable };
