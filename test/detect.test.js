'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { isOnPath } = require('../src/core/detect');

test('isOnPath finds a binary that exists', () => {
  // node is running this test, so it must be resolvable.
  assert.equal(isOnPath('node'), true);
});

test('isOnPath returns false for a nonexistent binary', () => {
  assert.equal(isOnPath('askonce-definitely-not-real-xyz-123'), false);
});
