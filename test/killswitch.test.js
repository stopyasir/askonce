'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const BIN = path.resolve(__dirname, '..', 'bin', 'askonce.js');

function sb() {
  return {
    home: fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-ks-home-')),
    state: fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-ks-state-')),
  };
}
function run(env, args, input) {
  return execFileSync(process.execPath, [BIN, ...args], {
    encoding: 'utf8', input: input || '',
    env: { ...process.env, HOME: env.home, ASKONCE_HOME: env.state },
  });
}
const clean = (env) => { for (const d of [env.home, env.state]) fs.rmSync(d, { recursive: true, force: true }); };
const hook = (command) => JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd: '/k/ks' });

test('--disable makes the hook inert; --enable restores gating', () => {
  const env = sb();
  run(env, ['mode', 'enforce']); // a mode that would normally deny
  assert.match(run(env, ['check', '--format', 'claude'], hook('rm -rf x')), /"permissionDecision":"deny"/);

  run(env, ['--disable']);
  assert.equal(run(env, ['check', '--format', 'claude'], hook('rm -rf x')).trim(), '', 'hook goes silent when disabled');
  assert.equal(run(env, ['check', '--shim', '--kind', 'bash', '--command', 'rm -rf x', '--format', 'plain']).trim(), 'allow', 'shim passes through when disabled');

  run(env, ['--enable']);
  assert.match(run(env, ['check', '--format', 'claude'], hook('rm -rf x')), /"permissionDecision":"deny"/, 'gating restored');
  clean(env);
});

test('--disable stops the turn-start directive injection', () => {
  const env = sb();
  const payload = JSON.stringify({ cwd: '/k/ks', hook_event_name: 'UserPromptSubmit' });
  assert.match(run(env, ['reset', '--agent', 'claude-code'], payload), /additionalContext/);
  run(env, ['--disable']);
  assert.equal(run(env, ['reset', '--agent', 'claude-code'], payload).trim(), '', 'no directive injected when disabled');
  clean(env);
});

test('auto `enable` does NOT install the invasive shell shim', () => {
  const env = sb();
  run(env, ['enable']); // wires detected native agents, but must not touch the shell
  const shimDir = path.join(env.state, 'state', 'shims'); // stateDir = ASKONCE_HOME/state
  assert.ok(!fs.existsSync(shimDir), 'the shim must not be auto-installed');
  clean(env);
});

test('explicit `enable shell-shim` still installs it (opt-in), with a small guarded set', () => {
  const env = sb();
  run(env, ['enable', 'shell-shim', '--no-rc']);
  const shimDir = path.join(env.state, 'state', 'shims');
  assert.ok(fs.existsSync(path.join(shimDir, '.askonce-dispatch')), 'opt-in shim should install');
  // git/npm/sudo are NOT guarded anymore (too invasive); rm still is.
  assert.ok(fs.existsSync(path.join(shimDir, 'rm')), 'rm is guarded');
  assert.ok(!fs.existsSync(path.join(shimDir, 'git')), 'git is no longer guarded');
  assert.ok(!fs.existsSync(path.join(shimDir, 'npm')), 'npm is no longer guarded');
  clean(env);
});
