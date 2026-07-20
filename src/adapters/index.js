'use strict';
/**
 * Adapter registry. Each adapter knows how to wire the agent-agnostic core into
 * one CLI agent, and declares its fidelity tier honestly:
 *
 *   full  (Tier 1): pre-flight batch assessment + one prompt + per-turn grant.
 *   gate  (Tier 2): native interception + approve-and-remember (no pre-list).
 *   shim  (Tier 3): PATH command-shim; works with ANY agent that shells out.
 */
const claudeCode = require('./claude-code');
const shellShim = require('./shell-shim');
const opencode = require('./opencode');
const generic = require('./generic-shim');

const REGISTRY = {
  'claude-code': claudeCode,
  'shell-shim': shellShim,
  opencode,
  aider: generic.forAgent('aider', 'Aider (Python pair-programmer)'),
  codex: generic.forAgent('codex', 'OpenAI Codex CLI'),
  gemini: generic.forAgent('gemini', 'Google Gemini CLI'),
  cursor: generic.forAgent('cursor', 'Cursor CLI'),
};

function list() {
  return Object.keys(REGISTRY).map((name) => ({
    name,
    tier: REGISTRY[name].tier,
    summary: REGISTRY[name].summary,
  }));
}

function get(name) {
  const a = REGISTRY[name];
  if (!a) throw new Error(`unknown agent "${name}". Try: ${Object.keys(REGISTRY).join(', ')}`);
  return a;
}

function install(name, opts) {
  return get(name).install(opts || {});
}

function uninstall(name, opts) {
  const a = get(name);
  return a.uninstall ? a.uninstall(opts || {}) : { ok: true, message: 'nothing to uninstall for this adapter' };
}

function doctor(name, opts) {
  const a = get(name);
  return a.doctor ? a.doctor(opts || {}) : { ok: true, message: 'no checks for this adapter' };
}

module.exports = { list, get, install, uninstall, doctor, REGISTRY };
