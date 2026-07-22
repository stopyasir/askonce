'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { decide } = require('../src/core/decide');
const { classify } = require('../src/core/classify');
const { defaults } = require('../src/core/config');
const { getInstruction } = require('../src/core/instruction');

function cfg(mode) { const c = defaults(); c.settings.mode = mode; return c; }
const bash = (command, c) => classify('Bash', { command }, c);
const edit = (file, c) => classify('Write', { file_path: file }, c);

// ---- unit: decide() under danger-only ----

test('danger-only auto-approves safe commands (no grant, no model needed)', () => {
  assert.equal(decide(bash('npm test', cfg('danger-only')), null, cfg('danger-only')).decision, 'allow');
  assert.equal(decide(bash('git status', cfg('danger-only')), null, cfg('danger-only')).decision, 'allow');
});

test('danger-only prompts (ask) for dangerous commands', () => {
  assert.equal(decide(bash('rm -rf build', cfg('danger-only')), null, cfg('danger-only')).decision, 'ask');
  assert.equal(decide(bash('git push --force', cfg('danger-only')), null, cfg('danger-only')).decision, 'ask');
});

test('danger-only auto-approves normal edits, prompts on secret paths', () => {
  assert.equal(decide(edit('/proj/src/app.js', cfg('danger-only')), null, cfg('danger-only')).decision, 'allow');
  assert.equal(decide(edit('/proj/.env', cfg('danger-only')), null, cfg('danger-only')).decision, 'ask');
});

test('danger-only still auto-approves read-only and askonce internals', () => {
  assert.equal(decide(classify('Read', {}, cfg('danger-only')), null, cfg('danger-only')).decision, 'allow');
  assert.equal(decide(bash('askonce reset', cfg('danger-only')), null, cfg('danger-only')).decision, 'allow');
});

test('default mode is unchanged (no grant -> ask)', () => {
  assert.equal(decide(bash('npm test', cfg('default')), null, cfg('default')).decision, 'ask');
});

test('danger-only directive tells the model to just proceed (no picker)', () => {
  const d = getInstruction('claude-code', 'danger-only');
  assert.match(d, /danger-only mode/);
  assert.ok(!/AskUserQuestion/.test(d), 'must not tell the model to batch/pick');
});

// ---- CLI end-to-end ----

test('mode danger-only via the CLI: safe auto-allows, dangerous asks', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-mode-'));
  const BIN = path.resolve(__dirname, '..', 'bin', 'askonce.js');
  const env = { ...process.env, ASKONCE_HOME: home };
  const run = (args, input) => execFileSync(process.execPath, [BIN, ...args], { encoding: 'utf8', input: input || '', env });
  const hook = (command) => JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd: '/k/m' });

  run(['mode', 'danger-only']);
  const safe = run(['check', '--format', 'claude'], hook('npm test'));
  assert.match(safe, /"permissionDecision":"allow"/);
  const danger = run(['check', '--format', 'claude'], hook('rm -rf /'));
  assert.equal(danger.trim(), '', 'dangerous op stays silent so the native prompt fires');

  fs.rmSync(home, { recursive: true, force: true });
});
