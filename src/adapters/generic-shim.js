'use strict';
/**
 * Generic Tier-3 adapter factory for agents that have no (verified) native hook
 * surface yet: Aider, Codex CLI, Gemini CLI, Cursor CLI, ...
 *
 * These all reduce to "use the universal shell shim". This wrapper delegates to
 * the shell-shim adapter and adds a one-line, agent-specific note so the install
 * output tells the user exactly what they're getting (command-level gating).
 */
const shellShim = require('./shell-shim');

function forAgent(name, label) {
  return {
    tier: 'shim',
    summary: `${label}: command-level gating via the universal shell shim.`,
    install(opts) {
      const res = shellShim.install(opts);
      res.message =
        `${label} uses askonce's universal shell shim (Tier 3: dangerous shell\n  commands only).\n\n  ` +
        res.message;
      return res;
    },
    uninstall(opts) { return shellShim.uninstall(opts); },
    doctor(opts) { return shellShim.doctor(opts); },
  };
}

module.exports = { forAgent };
