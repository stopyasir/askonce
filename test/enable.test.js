'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const BIN = path.resolve(__dirname, '..', 'bin', 'askonce.js');

// Fresh fake HOME + state per run so we never touch the real user config.
function sandbox() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-enable-home-'));
  const state = fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-enable-state-'));
  return { home, state };
}
function run(env, args) {
  return execFileSync(process.execPath, [BIN, ...args], {
    encoding: 'utf8',
    env: { ...process.env, HOME: env.home, ASKONCE_HOME: env.state },
  });
}
const userSettings = (env) => path.join(env.home, '.claude', 'settings.json');

test('enable claude-code defaults to GLOBAL (user) scope', () => {
  const env = sandbox();
  run(env, ['enable', 'claude-code']); // no --project
  assert.ok(fs.existsSync(userSettings(env)), 'wrote to ~/.claude/settings.json');
  const s = JSON.parse(fs.readFileSync(userSettings(env), 'utf8'));
  assert.ok(JSON.stringify(s).includes('askonce'), 'hooks present');
  assert.ok(fs.existsSync(path.join(env.home, '.claude', 'skills', 'askonce', 'SKILL.md')), 'skill installed');
});

test('disable claude-code removes the global wiring', () => {
  const env = sandbox();
  run(env, ['enable', 'claude-code']);
  run(env, ['disable', 'claude-code']);
  const s = JSON.parse(fs.readFileSync(userSettings(env), 'utf8'));
  assert.ok(!JSON.stringify(s).includes('askonce'), 'hooks removed');
});

test('install/uninstall still work as aliases', () => {
  const env = sandbox();
  const out = run(env, ['install', 'claude-code']);
  assert.match(out, /OK/);
  assert.ok(JSON.stringify(JSON.parse(fs.readFileSync(userSettings(env), 'utf8'))).includes('askonce'));
  run(env, ['uninstall', 'claude-code']);
  assert.ok(!JSON.stringify(JSON.parse(fs.readFileSync(userSettings(env), 'utf8'))).includes('askonce'));
});
