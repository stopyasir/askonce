'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { decide, isAskonceConfirmCommand } = require('../src/core/decide');
const { classify } = require('../src/core/classify');
const { defaults } = require('../src/core/config');

function cfg(enforce) { const c = defaults(); c.settings.mode = enforce ? 'enforce' : 'default'; return c; }
const bash = (command, c) => classify('Bash', { command }, c);

// ---- unit: decide() under enforce ----

test('enforce OFF keeps the old nudge behavior (no grant -> ask)', () => {
  assert.equal(decide(bash('npm test', cfg(false)), null, cfg(false)).decision, 'ask');
});

test('enforce ON blocks an un-approved action (deny)', () => {
  const r = decide(bash('npm test', cfg(true)), null, cfg(true));
  assert.equal(r.decision, 'deny');
  assert.match(r.reason, /askonce confirm/);
});

test('enforce ON always sends `askonce confirm` to the native prompt (ask)', () => {
  assert.equal(decide(bash('askonce confirm --summary "x"', cfg(true)), null, cfg(true)).decision, 'ask');
  assert.equal(isAskonceConfirmCommand('askonce confirm --summary "x"'), true);
  assert.equal(isAskonceConfirmCommand('askonce grant --approve-all'), false);
});

test('enforce ON allows communication/planning tools', () => {
  assert.equal(decide(classify('AskUserQuestion', {}, cfg(true)), null, cfg(true)).decision, 'allow');
  assert.equal(decide(classify('TodoWrite', {}, cfg(true)), null, cfg(true)).decision, 'allow');
});

test('enforce ON: a model self-grant (no approvedByUser) does NOT bypass', () => {
  const selfGrant = { approveAll: true }; // what `askonce grant` writes
  assert.equal(decide(bash('rm -rf build', cfg(true)), selfGrant, cfg(true)).decision, 'deny');
});

test('enforce ON: a user-approved grant (from confirm) DOES allow', () => {
  const userGrant = { approveAll: true, approvedByUser: true }; // what `askonce confirm` writes
  assert.equal(decide(bash('rm -rf build', cfg(true)), userGrant, cfg(true)).decision, 'allow');
});

test('enforce OFF: an approveAll grant allows regardless of approvedByUser (picker flow)', () => {
  assert.equal(decide(bash('rm -rf build', cfg(false)), { approveAll: true }, cfg(false)).decision, 'allow');
});

// ---- CLI: deny -> confirm -> allow, end to end ----

test('enforce end-to-end via the CLI', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-enf-'));
  const BIN = path.resolve(__dirname, '..', 'bin', 'askonce.js');
  const env = { ...process.env, ASKONCE_HOME: home };
  const run = (args, input) => execFileSync(process.execPath, [BIN, ...args], { encoding: 'utf8', input: input || '', env });
  const hook = (command, cwd) => JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd });

  run(['enforce', 'on']);
  // un-approved action is blocked
  const denied = run(['check', '--format', 'claude'], hook('rm -rf build', '/k/enf'));
  assert.match(denied, /"permissionDecision":"deny"/);
  // user approves via confirm (this is what the native prompt gates)
  run(['confirm', '--key', '/k/enf']);
  // now the same action is allowed
  const allowed = run(['check', '--format', 'claude'], hook('rm -rf build', '/k/enf'));
  assert.match(allowed, /"permissionDecision":"allow"/);

  fs.rmSync(home, { recursive: true, force: true });
});
