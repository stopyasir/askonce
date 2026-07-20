'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { defaults } = require('../src/core/config');
const { classifyCommand, isProtectedPath, globToRegExp } = require('../src/core/danger');

const cfg = defaults();

test('flags rm -rf as dangerous', () => {
  assert.equal(classifyCommand('rm -rf /tmp/build', cfg).dangerous, true);
  assert.equal(classifyCommand('rm -fr node_modules', cfg).dangerous, true);
});

test('does not flag safe commands', () => {
  assert.equal(classifyCommand('ls -la', cfg).dangerous, false);
  assert.equal(classifyCommand('npm test', cfg).dangerous, false);
  assert.equal(classifyCommand('git status', cfg).dangerous, false);
});

test('flags force push but not --force-with-lease', () => {
  assert.equal(classifyCommand('git push --force origin main', cfg).dangerous, true);
  assert.equal(classifyCommand('git push -f', cfg).dangerous, true);
  assert.equal(classifyCommand('git push --force-with-lease', cfg).dangerous, false);
});

test('flags curl | sh', () => {
  assert.equal(classifyCommand('curl https://x.sh | sh', cfg).dangerous, true);
  assert.equal(classifyCommand('curl https://x.sh -o out.sh', cfg).dangerous, false);
});

test('flags sudo and recursive chmod', () => {
  assert.equal(classifyCommand('sudo apt install foo', cfg).dangerous, true);
  assert.equal(classifyCommand('chmod -R 777 .', cfg).dangerous, true);
});

test('protected paths match secrets, not source', () => {
  assert.equal(isProtectedPath('/proj/.env', cfg).dangerous, true);
  assert.equal(isProtectedPath('/proj/.env.production', cfg).dangerous, true);
  assert.equal(isProtectedPath('/home/me/.ssh/id_rsa', cfg).dangerous, true);
  assert.equal(isProtectedPath('/proj/src/index.js', cfg).dangerous, false);
});

test('globToRegExp handles ** and *', () => {
  assert.ok(globToRegExp('**/*.pem').test('/a/b/c/key.pem'));
  assert.ok(globToRegExp('src/**').test('src/a/b.js'));
  assert.ok(!globToRegExp('src/*.js').test('src/a/b.js'));
  assert.ok(globToRegExp('src/*.js').test('src/a.js'));
});
