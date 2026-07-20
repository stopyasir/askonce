'use strict';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const fs = require('fs');
const path = require('path');

// Hermetic: point askonce at a throwaway home BEFORE loading modules that read it.
process.env.ASKONCE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-grant-'));
const grant = require('../src/core/grant');

test('write/read roundtrip', () => {
  const g = grant.empty('proj', '2026-01-01T00:00:00Z');
  g.approveAll = true;
  grant.write('proj', g);
  const r = grant.read('proj');
  assert.equal(r.approveAll, true);
  assert.equal(r.key, 'proj');
});

test('reset removes the grant', () => {
  grant.write('temp', grant.empty('temp'));
  assert.ok(grant.read('temp'));
  grant.reset('temp');
  assert.equal(grant.read('temp'), null);
});

test('matches: bash exact and prefix', () => {
  const g = grant.empty('m1');
  grant.addEntry(g, { kind: 'bash', value: 'npm test', mode: 'exact' });
  grant.addEntry(g, { kind: 'bash', value: 'git ', mode: 'prefix' });
  assert.equal(grant.matches(g, { kind: 'bash', command: 'npm test' }), true);
  assert.equal(grant.matches(g, { kind: 'bash', command: 'npm run x' }), false);
  assert.equal(grant.matches(g, { kind: 'bash', command: 'git status' }), true);
});

test('matches: edit glob', () => {
  const g = grant.empty('m2');
  grant.addEntry(g, { kind: 'edit', value: 'src/**', mode: 'glob' });
  assert.equal(grant.matches(g, { kind: 'edit', path: 'src/a/b.js' }), true);
  assert.equal(grant.matches(g, { kind: 'edit', path: 'test/a.js' }), false);
});

test('matches: tool by name', () => {
  const g = grant.empty('m3');
  grant.addEntry(g, { kind: 'mcp', value: 'mcp__github__create_issue', mode: 'tool' });
  assert.equal(grant.matches(g, { kind: 'mcp', tool: 'mcp__github__create_issue' }), true);
  assert.equal(grant.matches(g, { kind: 'mcp', tool: 'mcp__github__delete_repo' }), false);
});

test.after(() => {
  try { fs.rmSync(process.env.ASKONCE_HOME, { recursive: true, force: true }); } catch (e) {}
});
