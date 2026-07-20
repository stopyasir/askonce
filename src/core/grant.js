'use strict';
/**
 * Per-turn (or per-shell) grant store. A grant records what the user approved
 * for the current unit of work. It lives as one small JSON file keyed by the
 * agent session (Claude Code) or terminal (shell shim).
 *
 * Lifetime is enforced externally: Claude Code's UserPromptSubmit hook calls
 * `reset` at the start of every turn, so a grant never outlives its task.
 */
const fs = require('fs');
const path = require('path');
const { grantsDir } = require('./paths');
const { globToRegExp } = require('./danger');

function safeKey(key) {
  return String(key || 'default').replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 120);
}

function grantPath(key) {
  return path.join(grantsDir(), safeKey(key) + '.json');
}

function read(key) {
  try {
    return JSON.parse(fs.readFileSync(grantPath(key), 'utf8'));
  } catch (e) {
    return null;
  }
}

function write(key, grant) {
  fs.mkdirSync(grantsDir(), { recursive: true });
  fs.writeFileSync(grantPath(key), JSON.stringify(grant, null, 2) + '\n', 'utf8');
  return grantPath(key);
}

function reset(key) {
  try {
    fs.unlinkSync(grantPath(key));
    return true;
  } catch (e) {
    return false;
  }
}

// A blank grant object. `nowIso` is injected so callers control timestamps
// (and tests stay deterministic).
function empty(key, nowIso) {
  return { key: safeKey(key), createdAt: nowIso || null, approveAll: false, entries: [] };
}

/**
 * Add a granular approval entry (used by "review one-by-one").
 * entry: { kind:'bash', value:'git status', mode:'exact'|'prefix' }
 *      | { kind:'edit', value:'src/**', mode:'glob' }
 *      | { kind:'mcp'|'web', value:'toolName', mode:'tool' }
 */
function addEntry(grant, entry) {
  grant.entries = grant.entries || [];
  grant.entries.push(entry);
  return grant;
}

// Does a stored grant cover this operation?
function matches(grant, op) {
  if (!grant) return false;
  if (grant.approveAll) return true;
  for (const e of grant.entries || []) {
    if (e.kind !== op.kind) continue;
    if (op.kind === 'bash') {
      if (e.mode === 'exact' && e.value === op.command) return true;
      if (e.mode === 'prefix' && typeof op.command === 'string' && op.command.startsWith(e.value)) return true;
    } else if (op.kind === 'edit') {
      if (e.mode === 'glob' && op.path) {
        try { if (globToRegExp(e.value).test(op.path)) return true; } catch (_) {}
      }
      if (e.mode === 'exact' && e.value === op.path) return true;
    } else {
      // mcp / web / other: match by tool name
      if (e.value === op.tool) return true;
    }
  }
  return false;
}

module.exports = { grantPath, read, write, reset, empty, addEntry, matches, safeKey };
