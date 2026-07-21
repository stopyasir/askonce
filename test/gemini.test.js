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
    home: fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-gem-home-')),
    state: fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-gem-state-')),
  };
}
function run(env, args, input) {
  return execFileSync(process.execPath, [BIN, ...args], {
    encoding: 'utf8', input: input || '',
    env: { ...process.env, HOME: env.home, ASKONCE_HOME: env.state },
  });
}
const gemSettings = (env) => path.join(env.home, '.gemini', 'settings.json');

test('gemini uses the pickerless confirm directive', () => {
  assert.match(getInstruction('gemini'), /askonce confirm/);
  assert.ok(!/AskUserQuestion/.test(getInstruction('gemini')));
});

test('enable gemini adds BeforeTool/BeforeAgent hooks and preserves existing settings', () => {
  const env = sandbox();
  fs.mkdirSync(path.dirname(gemSettings(env)), { recursive: true });
  fs.writeFileSync(gemSettings(env), JSON.stringify({ theme: 'dark', mcpServers: { x: {} } }));
  run(env, ['enable', 'gemini']);
  const s = JSON.parse(fs.readFileSync(gemSettings(env), 'utf8'));
  assert.equal(s.theme, 'dark', 'existing key preserved');
  assert.ok(s.mcpServers && s.mcpServers.x, 'nested existing key preserved');
  const blob = JSON.stringify(s);
  assert.ok(blob.includes('check --format gemini'), 'BeforeTool wired');
  assert.ok(blob.includes('reset --agent gemini'), 'BeforeAgent wired');
  assert.ok(s.hooks.BeforeTool && s.hooks.BeforeAgent, 'both events present');
});

test('disable gemini removes hooks but keeps other settings', () => {
  const env = sandbox();
  fs.mkdirSync(path.dirname(gemSettings(env)), { recursive: true });
  fs.writeFileSync(gemSettings(env), JSON.stringify({ theme: 'dark' }));
  run(env, ['enable', 'gemini']);
  run(env, ['disable', 'gemini']);
  const s = JSON.parse(fs.readFileSync(gemSettings(env), 'utf8'));
  assert.equal(s.theme, 'dark');
  assert.ok(!JSON.stringify(s).includes('askonce'));
});

test('gemini check format emits top-level decision:allow when granted', () => {
  const env = sandbox();
  run(env, ['confirm', '--key', '/k/g']);
  const payload = JSON.stringify({ tool_name: 'run_shell_command', tool_input: { command: 'rm -rf build' }, cwd: '/k/g' });
  const out = run(env, ['check', '--format', 'gemini'], payload);
  assert.match(out, /"decision":"allow"/);
  assert.ok(!out.includes('permissionDecision'), 'must use Gemini format, not Claude format');
});

test('gemini check stays silent (normal flow) with no grant', () => {
  const env = sandbox();
  const payload = JSON.stringify({ tool_name: 'run_shell_command', tool_input: { command: 'rm -rf build' }, cwd: '/k/g2' });
  assert.equal(run(env, ['check', '--format', 'gemini'], payload).trim(), '');
});

test('reset --agent gemini injects BeforeAgent additionalContext', () => {
  const env = sandbox();
  const out = run(env, ['reset', '--agent', 'gemini'], JSON.stringify({ cwd: '/k/g3' }));
  assert.match(out, /"hookEventName":"BeforeAgent"/);
  assert.match(out, /additionalContext/);
  assert.match(out, /askonce confirm/);
});

test('ASKONCE_LOG captures the raw hook payload for debugging', () => {
  const env = sandbox();
  const logfile = path.join(env.state, 'dbg.log');
  const payload = JSON.stringify({ tool_name: 'run_shell_command', tool_input: { command: 'ls' }, cwd: '/k/g4' });
  execFileSync(process.execPath, [BIN, 'check', '--format', 'gemini'], {
    encoding: 'utf8', input: payload,
    env: { ...process.env, HOME: env.home, ASKONCE_HOME: env.state, ASKONCE_LOG: logfile },
  });
  const logged = fs.readFileSync(logfile, 'utf8');
  assert.match(logged, /run_shell_command/, 'raw payload captured');
});
