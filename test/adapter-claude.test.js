'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cc = require('../src/adapters/claude-code');

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-cc-')); }

// Run a function with cwd set to a fresh temp dir, always restoring cwd.
function inTemp(fn) {
  const dir = tmp();
  const cwd = process.cwd();
  try {
    process.chdir(dir);
    fs.mkdirSync('.claude');
    return fn(dir);
  } finally {
    process.chdir(cwd);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('install REFUSES to clobber malformed settings.json', () => {
  inTemp(() => {
    const bad = '{ this is not valid json,,, ';
    fs.writeFileSync('.claude/settings.json', bad);
    const res = cc.install({ scope: 'project' });
    assert.equal(res.ok, false);
    assert.match(res.message, /not valid JSON/);
    // The file must be byte-for-byte unchanged.
    assert.equal(fs.readFileSync('.claude/settings.json', 'utf8'), bad);
  });
});

test('install merges into valid settings and preserves unrelated content', () => {
  inTemp(() => {
    fs.writeFileSync('.claude/settings.json', JSON.stringify({
      hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo mine' }] }] },
      somethingElse: true,
    }));
    const res = cc.install({ scope: 'project' });
    assert.equal(res.ok, true);
    const s = JSON.parse(fs.readFileSync('.claude/settings.json', 'utf8'));
    assert.equal(s.somethingElse, true, 'unrelated top-level key preserved');
    assert.equal(s.hooks.PreToolUse.length, 2, 'my hook + askonce hook');
    assert.ok(JSON.stringify(s).includes('echo mine'), 'unrelated hook preserved');
    assert.ok(JSON.stringify(s).includes('askonce'), 'askonce hook added');
  });
});

test('install then uninstall removes only askonce, leaves the rest', () => {
  inTemp(() => {
    fs.writeFileSync('.claude/settings.json', JSON.stringify({
      hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo mine' }] }] },
    }));
    cc.install({ scope: 'project' });
    const res = cc.uninstall({ scope: 'project' });
    assert.equal(res.ok, true);
    const s = JSON.parse(fs.readFileSync('.claude/settings.json', 'utf8'));
    assert.ok(JSON.stringify(s).includes('echo mine'), 'unrelated hook survives uninstall');
    assert.ok(!JSON.stringify(s).includes('askonce'), 'askonce hook removed');
  });
});

test('uninstall on a missing file is a safe no-op', () => {
  inTemp(() => {
    const res = cc.uninstall({ scope: 'project' });
    assert.equal(res.ok, true);
    assert.match(res.message, /nothing to remove/);
  });
});

test('uninstall REFUSES to clobber malformed settings.json', () => {
  inTemp(() => {
    const bad = '{oops';
    fs.writeFileSync('.claude/settings.json', bad);
    const res = cc.uninstall({ scope: 'project' });
    assert.equal(res.ok, false);
    assert.equal(fs.readFileSync('.claude/settings.json', 'utf8'), bad);
  });
});
