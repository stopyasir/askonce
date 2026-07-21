'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const shellrc = require('../src/core/shellrc');

function tmpFile() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'askonce-rc-'));
  return path.join(d, '.zshrc');
}

test('ensurePathLine adds the block once (idempotent)', () => {
  const file = tmpFile();
  fs.writeFileSync(file, '# my rc\nexport FOO=1\n');
  const r1 = shellrc.ensurePathLine('/opt/shims', file);
  assert.equal(r1.changed, true);
  const after1 = fs.readFileSync(file, 'utf8');
  assert.ok(after1.includes('export PATH="/opt/shims:$PATH"'));
  assert.ok(after1.includes('# my rc'), 'existing content preserved');

  const r2 = shellrc.ensurePathLine('/opt/shims', file);
  assert.equal(r2.changed, false, 'second call is a no-op');
  const after2 = fs.readFileSync(file, 'utf8');
  assert.equal((after2.match(/askonce shim/g) || []).length, 2, 'only one begin+end pair');
});

test('removePathLine strips exactly the block it added', () => {
  const file = tmpFile();
  fs.writeFileSync(file, '# my rc\n');
  shellrc.ensurePathLine('/opt/shims', file);
  const r = shellrc.removePathLine(file);
  assert.equal(r.changed, true);
  const after = fs.readFileSync(file, 'utf8');
  assert.ok(!after.includes('askonce'), 'block removed');
  assert.ok(after.includes('# my rc'), 'original content kept');
});

test('removePathLine is a no-op when nothing was added', () => {
  const file = tmpFile();
  fs.writeFileSync(file, 'export BAR=2\n');
  const r = shellrc.removePathLine(file);
  assert.equal(r.changed, false);
});
