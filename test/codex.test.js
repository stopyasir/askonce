'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { getInstruction } = require('../src/core/instruction');

const BIN = path.resolve(__dirname, '..', 'bin', 'askonce.js');

function sandbox() {
  return {
    home: fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-codex-home-')),
    state: fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-codex-state-')),
  };
}
function run(env, args, input) {
  return execFileSync(process.execPath, [BIN, ...args], {
    encoding: 'utf8',
    input: input || '',
    env: { ...process.env, HOME: env.home, ASKONCE_HOME: env.state },
  });
}
const codexHooks = (env) => path.join(env.home, '.codex', 'hooks.json');

test('per-agent directives differ: codex uses confirm, claude-code uses the picker', () => {
  assert.match(getInstruction('codex'), /askonce confirm/);
  assert.ok(!/AskUserQuestion/.test(getInstruction('codex')), 'codex directive must not mention the picker');
  assert.match(getInstruction('claude-code'), /AskUserQuestion/);
});

test('enable codex writes native hooks to ~/.codex/hooks.json', () => {
  const env = sandbox();
  run(env, ['enable', 'codex']); // user scope (global) by default
  assert.ok(fs.existsSync(codexHooks(env)), 'hooks.json created');
  const h = JSON.parse(fs.readFileSync(codexHooks(env), 'utf8'));
  const blob = JSON.stringify(h);
  assert.ok(blob.includes('check --format hook'), 'PreToolUse wired');
  assert.ok(blob.includes('reset --agent codex'), 'UserPromptSubmit wired with codex agent');
});

test('disable codex removes the hooks', () => {
  const env = sandbox();
  run(env, ['enable', 'codex']);
  run(env, ['disable', 'codex']);
  const h = JSON.parse(fs.readFileSync(codexHooks(env), 'utf8'));
  assert.ok(!JSON.stringify(h).includes('askonce'));
});

test('confirm is NOT auto-allowed (so it triggers the agent native prompt)', () => {
  const env = sandbox();
  const payload = JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'askonce confirm --summary "x"' }, cwd: '/k/cf1' });
  const out = run(env, ['check', '--format', 'hook'], payload);
  assert.equal(out.trim(), '', 'confirm must ask (empty output), not auto-allow');
});

test('confirm records batch approval; later ops auto-allow', () => {
  const env = sandbox();
  run(env, ['confirm', '--summary', 'make the files', '--key', '/k/cf2']);
  const payload = JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'rm -rf build' }, cwd: '/k/cf2' });
  const out = run(env, ['check', '--format', 'hook'], payload);
  assert.match(out, /"permissionDecision":"allow"/);
});

test('codex UserPromptSubmit reset injects the codex directive', () => {
  const env = sandbox();
  const out = run(env, ['reset', '--agent', 'codex'], JSON.stringify({ cwd: '/k/cf3', hook_event_name: 'UserPromptSubmit' }));
  assert.match(out, /additionalContext/);
  assert.match(out, /askonce confirm/);
});
