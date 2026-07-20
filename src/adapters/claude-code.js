'use strict';
/**
 * Claude Code adapter (Tier 1: full experience).
 *
 * Wires two hooks into settings.json:
 *   PreToolUse       -> `askonce check --format claude`  (auto-approves grants)
 *   UserPromptSubmit -> `askonce reset`                  (new turn = fresh grant)
 *
 * and installs the bundled skill that teaches the model to assess + batch-ask.
 *
 * The manual wiring here is for people who installed askonce via npm. Plugin
 * users get the same hooks + skill declaratively from the bundled plugin.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');

const BIN = path.resolve(__dirname, '..', '..', 'bin', 'askonce.js');
const NODE = process.execPath;
const SKILL_SRC = path.resolve(__dirname, '..', '..', 'adapters', 'claude-code', 'plugin', 'skills', 'askonce', 'SKILL.md');

// Quote for a POSIX/Windows shell command string.
const q = (s) => `"${s}"`;
const checkCmd = () => `${q(NODE)} ${q(BIN)} check --format claude`;
const resetCmd = () => `${q(NODE)} ${q(BIN)} reset`;

const MARKER = 'askonce'; // used to detect/replace our own entries

function settingsPath(scope) {
  const dir = scope === 'user' ? path.join(os.homedir(), '.claude') : path.join(process.cwd(), '.claude');
  return path.join(dir, 'settings.json');
}

function skillDir(scope) {
  const dir = scope === 'user' ? path.join(os.homedir(), '.claude') : path.join(process.cwd(), '.claude');
  return path.join(dir, 'skills', 'askonce');
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return {}; }
}

function containsMarker(hookGroup) {
  return (hookGroup.hooks || []).some((h) => typeof h.command === 'string' && h.command.includes(MARKER));
}

function install(opts) {
  const scope = opts.scope === 'user' ? 'user' : 'project';
  const file = settingsPath(scope);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const settings = readJson(file);
  settings.hooks = settings.hooks || {};

  // PreToolUse: match all tools, add our check (unless already present).
  settings.hooks.PreToolUse = (settings.hooks.PreToolUse || []).filter((g) => !containsMarker(g));
  settings.hooks.PreToolUse.push({
    matcher: '*',
    hooks: [{ type: 'command', command: checkCmd() }],
  });

  // UserPromptSubmit: reset the grant each turn.
  settings.hooks.UserPromptSubmit = (settings.hooks.UserPromptSubmit || []).filter((g) => !containsMarker(g));
  settings.hooks.UserPromptSubmit.push({
    hooks: [{ type: 'command', command: resetCmd() }],
  });

  fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n', 'utf8');

  // Install the skill so the model knows to assess + batch-ask.
  let skillMsg = '';
  try {
    const dst = skillDir(scope);
    fs.mkdirSync(dst, { recursive: true });
    fs.copyFileSync(SKILL_SRC, path.join(dst, 'SKILL.md'));
    skillMsg = ` + skill at ${path.join(dst, 'SKILL.md')}`;
  } catch (e) {
    skillMsg = ` (skill copy skipped: ${e.message})`;
  }

  return {
    ok: true,
    message: `Claude Code wired (${scope}) in ${file}${skillMsg}. Restart Claude Code to load hooks.`,
  };
}

function uninstall(opts) {
  const scope = opts.scope === 'user' ? 'user' : 'project';
  const file = settingsPath(scope);
  const settings = readJson(file);
  if (settings.hooks) {
    for (const evt of ['PreToolUse', 'UserPromptSubmit']) {
      if (Array.isArray(settings.hooks[evt])) {
        settings.hooks[evt] = settings.hooks[evt].filter((g) => !containsMarker(g));
        if (!settings.hooks[evt].length) delete settings.hooks[evt];
      }
    }
    fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n', 'utf8');
  }
  return { ok: true, message: `Removed askonce hooks from ${file}` };
}

function doctor(opts) {
  const scope = opts.scope === 'user' ? 'user' : 'project';
  const file = settingsPath(scope);
  const settings = readJson(file);
  const has = (evt) => Array.isArray(settings.hooks && settings.hooks[evt]) && settings.hooks[evt].some(containsMarker);
  const ok = has('PreToolUse') && has('UserPromptSubmit');
  const binOk = fs.existsSync(BIN);
  return {
    ok: ok && binOk,
    message: [
      `settings:        ${file}`,
      `PreToolUse hook: ${has('PreToolUse') ? 'yes' : 'MISSING'}`,
      `UserPromptSubmit:${has('UserPromptSubmit') ? 'yes' : 'MISSING'}`,
      `bin resolvable:  ${binOk ? 'yes' : 'MISSING (' + BIN + ')'}`,
    ].join('\n  '),
  };
}

module.exports = {
  tier: 'full',
  summary: 'Native hooks + skill: assess, one batch prompt, per-turn grant.',
  install,
  uninstall,
  doctor,
  // exported for tests / plugin generation
  _internal: { checkCmd, resetCmd, settingsPath, skillDir },
};
