'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { defaults } = require('../src/core/config');
const { classify } = require('../src/core/classify');
const { decide, decideShim, isAskonceSelfCommand } = require('../src/core/decide');

const cfg = defaults();
const op = (name, input) => classify(name, input, cfg);

test('read-only ops are auto-allowed with no grant', () => {
  assert.equal(decide(op('Read', {}), null, cfg).decision, 'allow');
});

test('askonce self-commands are always allowed', () => {
  assert.equal(decide(op('Bash', { command: 'askonce grant --approve-all' }), null, cfg).decision, 'allow');
  assert.equal(isAskonceSelfCommand('npx askonce reset'), true);
});

test('askonce self-command detection rejects shell chaining', () => {
  assert.equal(isAskonceSelfCommand('askonce grant --approve-all && rm -rf /'), false);
  assert.equal(isAskonceSelfCommand('askonce grant; rm -rf /'), false);
  assert.equal(isAskonceSelfCommand('echo hi && askonce grant'), false);
});

test('unknown command with no grant asks', () => {
  assert.equal(decide(op('Bash', { command: 'npm test' }), null, cfg).decision, 'ask');
});

test('approve-all grant allows everything', () => {
  const grant = { approveAll: true, entries: [] };
  assert.equal(decide(op('Bash', { command: 'rm -rf x' }), grant, cfg).decision, 'allow');
});

test('selective grant allows only matches', () => {
  const grant = { approveAll: false, entries: [{ kind: 'bash', value: 'npm test', mode: 'exact' }] };
  assert.equal(decide(op('Bash', { command: 'npm test' }), grant, cfg).decision, 'allow');
  assert.equal(decide(op('Bash', { command: 'npm run build' }), grant, cfg).decision, 'ask');
});

test('shim only gates dangerous commands', () => {
  assert.equal(decideShim(op('Bash', { command: 'npm test' }), null, cfg).decision, 'allow');
  assert.equal(decideShim(op('Bash', { command: 'rm -rf x' }), null, cfg).decision, 'ask');
  assert.equal(decideShim(op('Bash', { command: 'rm -rf x' }), { approveAll: true }, cfg).decision, 'allow');
});
