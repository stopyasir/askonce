'use strict';
/**
 * Universal shell-shim adapter (Tier 3): works with ANY CLI agent that runs
 * shell commands. Installs a directory of symlinks (named after guarded
 * commands) that all point at the materialized shim dispatcher. Prepend the dir
 * to PATH and every guarded command routes through askonce first.
 *
 * This is the "works everywhere" fallback. It only sees shell commands, not an
 * agent's in-process file edits or MCP calls, which is why it's Tier 3.
 */
const fs = require('fs');
const path = require('path');
const { stateDir } = require('../core/paths');

const NODE = process.execPath;
const BIN = path.resolve(__dirname, '..', '..', 'bin', 'askonce.js');
const TEMPLATE = path.resolve(__dirname, '..', '..', 'shim', 'askonce-shim.sh');
const { flagPath } = require('../core/killswitch');

// Commands the shim guards. Kept deliberately SMALL: only destructive commands
// that are rare in normal use. It intentionally does NOT include git, npm, curl,
// sudo, docker, etc., because your shell prompt, dependency installers, and your
// agent run those constantly, and intercepting them makes the terminal unusable.
// Extend for a specific need with: askonce enable shell-shim --commands rm,git,...
const GUARDED = [
  'rm', 'rmdir', 'dd', 'mkfs', 'shutdown', 'reboot', 'halt', 'poweroff',
];

function shimDir() {
  return path.join(stateDir(), 'shims');
}

function install(opts) {
  const dir = shimDir();
  fs.mkdirSync(dir, { recursive: true });

  // Materialize the dispatcher with absolute paths substituted in.
  const tmpl = fs.readFileSync(TEMPLATE, 'utf8')
    .replace(/@@NODE@@/g, NODE)
    .replace(/@@BIN@@/g, BIN)
    .replace(/@@SHIM_DIR@@/g, dir)
    .replace(/@@DISABLED_FLAG@@/g, flagPath());
  const dispatch = path.join(dir, '.askonce-dispatch');
  fs.writeFileSync(dispatch, tmpl, { mode: 0o755 });
  fs.chmodSync(dispatch, 0o755);

  const guarded = Array.isArray(opts.commands) && opts.commands.length ? opts.commands : GUARDED;
  let linked = 0;
  for (const cmd of guarded) {
    const link = path.join(dir, cmd);
    try { fs.unlinkSync(link); } catch (e) {}
    try {
      fs.symlinkSync('.askonce-dispatch', link);
      linked++;
    } catch (e) {
      // Fallback for filesystems without symlinks: copy the dispatcher.
      try { fs.copyFileSync(dispatch, link); fs.chmodSync(link, 0o755); linked++; } catch (_) {}
    }
  }

  return {
    ok: true,
    dir,
    linked,
    message: [
      `Installed ${linked} command shim(s) in ${dir}`,
      '',
      'Add this to your shell profile (~/.zshrc or ~/.bashrc) so any agent picks it up:',
      `  export PATH="${dir}:$PATH"`,
      '',
      'Then reload your shell. Safe commands run normally; dangerous ones ask once',
      'and can be approved for the whole shell session.',
    ].join('\n  '),
  };
}

function uninstall() {
  const dir = shimDir();
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  return { ok: true, message: `Removed shim dir ${dir}. Remove it from PATH in your shell profile.` };
}

function doctor() {
  const dir = shimDir();
  const onPath = (process.env.PATH || '').split(path.delimiter).includes(dir);
  const dispatch = path.join(dir, '.askonce-dispatch');
  return {
    ok: fs.existsSync(dispatch) && onPath,
    message: [
      `shim dir:      ${dir}`,
      `dispatcher:    ${fs.existsSync(dispatch) ? 'yes' : 'MISSING (run: askonce install shell-shim)'}`,
      `on PATH:       ${onPath ? 'yes' : 'NO (add it to your shell profile)'}`,
    ].join('\n  '),
  };
}

module.exports = {
  tier: 'shim',
  summary: 'Universal PATH shim; gates dangerous shell commands for any agent.',
  install,
  uninstall,
  doctor,
  GUARDED,
  _internal: { shimDir },
};
