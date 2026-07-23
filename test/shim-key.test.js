'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const BIN = path.resolve(__dirname, '..', 'bin', 'askonce.js');

// Regression: the shim used to key grants by the TTY ("shell:not a tty"), so a
// plain `askonce grant --approve-all` (keyed by cwd) never matched it. The shim
// now uses no --key, defaulting to cwd like grant, so one Approve-all covers it.
test('cwd-keyed `grant --approve-all` covers a no-key shim check in the same dir', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-key-home-'));
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-key-work-'));
  const env = { ...process.env, ASKONCE_HOME: home };
  // cwd controls process.cwd() of the spawned askonce, mirroring how the shim
  // (and a user's `askonce grant`) run in the shell's directory.
  const runIn = (cwd, args) => execFileSync(process.execPath, [BIN, ...args], { cwd, encoding: 'utf8', env }).trim();
  const shimCheck = (cwd) => runIn(cwd, ['check', '--shim', '--kind', 'bash', '--command', 'rm -rf build', '--format', 'plain']);

  // Before approval the shim gates the dangerous command.
  assert.equal(shimCheck(work), 'ask');

  // A plain approve-all in that directory (no --key)...
  runIn(work, ['grant', '--approve-all']);

  // ...now satisfies the shim check from the same directory. No TTY key needed.
  assert.equal(shimCheck(work), 'allow');

  // ...but does NOT leak into a different directory.
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-key-other-'));
  assert.equal(shimCheck(other), 'ask');

  for (const d of [home, work, other]) fs.rmSync(d, { recursive: true, force: true });
});
