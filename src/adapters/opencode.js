'use strict';
/**
 * opencode adapter (Tier 2: native gate, EXPERIMENTAL).
 *
 * opencode supports JS/TS plugins that can intercept tool execution. We drop in
 * a plugin that calls `askonce check --shim` and blocks dangerous, ungranted
 * commands. Because opencode's plugin API varies by version and it isn't
 * installed in every environment, this ships as best-effort: `doctor` tells the
 * user to verify against their version, and the generated file is plain and
 * easy to audit.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');

const NODE = process.execPath;
const BIN = path.resolve(__dirname, '..', '..', 'bin', 'askonce.js');

function pluginDir(scope) {
  return scope === 'project'
    ? path.join(process.cwd(), '.opencode', 'plugin')
    : path.join(os.homedir(), '.config', 'opencode', 'plugin');
}

function pluginSource() {
  // Kept intentionally small and readable. Uses execFileSync so there is no
  // shell-injection surface from the command string.
  return `// askonce plugin for opencode (auto-generated, EXPERIMENTAL).
// Blocks dangerous shell commands unless approved for this project session.
const { execFileSync } = require('child_process');
const NODE = ${JSON.stringify(NODE)};
const BIN = ${JSON.stringify(BIN)};

function decide(command) {
  try {
    const out = execFileSync(NODE, [BIN, 'check', '--shim', '--kind', 'bash',
      '--command', command, '--key', 'opencode:' + process.cwd(), '--format', 'plain'],
      { encoding: 'utf8' });
    return out.trim();
  } catch (e) { return 'ask'; }
}

module.exports = async () => ({
  // opencode calls this before a tool runs; throwing blocks it.
  'tool.execute.before': async (input, output) => {
    const tool = (input && input.tool) || '';
    if (tool !== 'bash') return;
    const command = (output && output.args && output.args.command) || '';
    if (decide(command) !== 'allow') {
      throw new Error('askonce blocked a dangerous command. Approve with: askonce grant --approve-all --key opencode:' + process.cwd());
    }
  },
});
`;
}

function install(opts) {
  const scope = opts.scope === 'project' ? 'project' : 'user';
  const dir = pluginDir(scope);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'askonce.js');
  fs.writeFileSync(file, pluginSource(), 'utf8');
  return {
    ok: true,
    message: [
      `Wrote opencode plugin (${scope}): ${file}`,
      'EXPERIMENTAL: verify the hook name ("tool.execute.before") matches your',
      'opencode version. Restart opencode to load it.',
    ].join('\n  '),
  };
}

function uninstall(opts) {
  const scope = opts.scope === 'project' ? 'project' : 'user';
  const file = path.join(pluginDir(scope), 'askonce.js');
  try { fs.unlinkSync(file); } catch (e) {}
  return { ok: true, message: `Removed ${file}` };
}

function doctor(opts) {
  const scope = opts.scope === 'project' ? 'project' : 'user';
  const file = path.join(pluginDir(scope), 'askonce.js');
  return {
    ok: fs.existsSync(file),
    message: [
      `plugin file:   ${file} ${fs.existsSync(file) ? '(present)' : '(MISSING)'}`,
      'note:          EXPERIMENTAL: confirm opencode loads plugins from this dir',
      '               and that the tool.execute.before hook fires on your version.',
    ].join('\n  '),
  };
}

module.exports = {
  tier: 'gate (experimental)',
  summary: 'opencode plugin: blocks dangerous shell commands (verify per version).',
  install,
  uninstall,
  doctor,
};
