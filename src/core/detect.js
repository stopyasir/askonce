'use strict';
/** Detect which CLI agents are installed, by looking for their binary on PATH. */
const { execFileSync } = require('child_process');

// Map a binary name -> the askonce adapter that handles it.
const AGENT_BINARIES = [
  { bin: 'claude', adapter: 'claude-code' },
  { bin: 'opencode', adapter: 'opencode' },
  { bin: 'aider', adapter: 'aider' },
  { bin: 'codex', adapter: 'codex' },
  { bin: 'gemini', adapter: 'gemini' },
  { bin: 'cursor', adapter: 'cursor' },
];

function isOnPath(name) {
  const finder = process.platform === 'win32' ? 'where' : 'which';
  try {
    execFileSync(finder, [name], { stdio: 'ignore' });
    return true;
  } catch (e) {
    return false;
  }
}

// Returns [{ bin, adapter }] for each detected agent.
function detectAgents() {
  return AGENT_BINARIES.filter((a) => isOnPath(a.bin));
}

module.exports = { isOnPath, detectAgents, AGENT_BINARIES };
