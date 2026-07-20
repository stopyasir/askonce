'use strict';
/**
 * Resolves where askonce stores its config and per-turn grant state.
 *
 * Everything is overridable via ASKONCE_HOME so tests (and CI) can run in a
 * sandbox without touching the real user config. We follow the XDG base-dir
 * spec where possible and fall back to ~/.config / ~/.local/state.
 */
const os = require('os');
const path = require('path');

function homeDir() {
  return process.env.HOME || process.env.USERPROFILE || os.homedir();
}

// A single override root. When set, config + state both live underneath it.
// This is what the test-suite uses to stay hermetic.
function root() {
  return process.env.ASKONCE_HOME || null;
}

function configDir() {
  if (root()) return path.join(root(), 'config');
  const xdg = process.env.XDG_CONFIG_HOME;
  return path.join(xdg || path.join(homeDir(), '.config'), 'askonce');
}

function stateDir() {
  if (root()) return path.join(root(), 'state');
  const xdg = process.env.XDG_STATE_HOME;
  return path.join(xdg || path.join(homeDir(), '.local', 'state'), 'askonce');
}

function configFile() {
  return path.join(configDir(), 'config.json');
}

function grantsDir() {
  return path.join(stateDir(), 'grants');
}

module.exports = { homeDir, configDir, stateDir, configFile, grantsDir };
