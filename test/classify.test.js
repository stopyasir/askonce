'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { defaults } = require('../src/core/config');
const { classify } = require('../src/core/classify');

const cfg = defaults();

test('classifies Bash', () => {
  const op = classify('Bash', { command: 'rm -rf x' }, cfg);
  assert.equal(op.kind, 'bash');
  assert.equal(op.dangerous, true);
  assert.equal(op.command, 'rm -rf x');
});

test('read-only tools are readonly', () => {
  for (const t of ['Read', 'Grep', 'Glob', 'LS']) {
    assert.equal(classify(t, {}, cfg).readonly, true, t + ' should be readonly');
  }
});

test('editing a secret path is dangerous', () => {
  const op = classify('Write', { file_path: '/proj/.env' }, cfg);
  assert.equal(op.kind, 'edit');
  assert.equal(op.dangerous, true);
});

test('editing a source path is not dangerous', () => {
  assert.equal(classify('Edit', { file_path: '/proj/src/app.js' }, cfg).dangerous, false);
});

test('mcp and web tools', () => {
  assert.equal(classify('mcp__github__create_issue', {}, cfg).kind, 'mcp');
  assert.equal(classify('WebFetch', { url: 'https://x' }, cfg).kind, 'web');
});
