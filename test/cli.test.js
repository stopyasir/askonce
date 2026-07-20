'use strict';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const BIN = path.resolve(__dirname, '..', 'bin', 'askonce.js');
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-cli-'));

// Run the real CLI the way a hook would, with a hermetic home.
function run(args, input) {
  return execFileSync(process.execPath, [BIN, ...args], {
    input: input || '',
    encoding: 'utf8',
    env: { ...process.env, ASKONCE_HOME: HOME },
  });
}

function hook(command, cwd) {
  return JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd, hook_event_name: 'PreToolUse' });
}

test('dangerous command with no grant -> ask (empty output)', () => {
  const out = run(['check', '--format', 'claude'], hook('rm -rf build', '/k/a'));
  assert.equal(out.trim(), '');
});

test('after approve-all, the same command is auto-allowed', () => {
  run(['grant', '--approve-all', '--key', '/k/b']);
  const out = run(['check', '--format', 'claude'], hook('rm -rf build', '/k/b'));
  assert.match(out, /"permissionDecision":"allow"/);
});

test('read-only tool is auto-allowed without any grant', () => {
  const payload = JSON.stringify({ tool_name: 'Read', tool_input: { file_path: 'x' }, cwd: '/k/c' });
  const out = run(['check', '--format', 'claude'], payload);
  assert.match(out, /"permissionDecision":"allow"/);
});

test('askonce own command is auto-allowed (no chicken-and-egg)', () => {
  const out = run(['check', '--format', 'claude'], hook('askonce grant --approve-all', '/k/d'));
  assert.match(out, /"permissionDecision":"allow"/);
});

test('reset (hook mode) clears the grant and injects the directive', () => {
  run(['grant', '--approve-all', '--key', '/k/e']);
  // hook-mode reset: cwd comes from stdin JSON
  const resetOut = run(['reset'], JSON.stringify({ cwd: '/k/e', hook_event_name: 'UserPromptSubmit' }));
  assert.match(resetOut, /additionalContext/);
  // grant should be gone now -> dangerous command asks again
  const out = run(['check', '--format', 'claude'], hook('rm -rf build', '/k/e'));
  assert.equal(out.trim(), '');
});

test('selective grant: only the approved command is allowed', () => {
  run(['grant', '--bash', 'npm test', '--key', '/k/f']);
  const allowed = run(['check', '--format', 'claude'], hook('npm test', '/k/f'));
  assert.match(allowed, /"permissionDecision":"allow"/);
  const asked = run(['check', '--format', 'claude'], hook('npm run deploy', '/k/f'));
  assert.equal(asked.trim(), '');
});

test('shim mode: safe command allowed, dangerous asks', () => {
  const safe = run(['check', '--shim', '--kind', 'bash', '--command', 'npm test', '--key', 'shell:x']);
  assert.equal(safe.trim(), 'allow');
  const danger = run(['check', '--shim', '--kind', 'bash', '--command', 'rm -rf /', '--key', 'shell:x']);
  assert.equal(danger.trim(), 'ask');
});

test.after(() => {
  try { fs.rmSync(HOME, { recursive: true, force: true }); } catch (e) {}
});
