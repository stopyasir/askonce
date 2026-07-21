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
const resetCmd = () => `${q(NODE)} ${q(BIN)} reset --agent claude-code`;

const MARKER = 'askonce'; // used to detect/replace our own entries

function settingsPath(scope) {
  const dir = scope === 'user' ? path.join(os.homedir(), '.claude') : path.join(process.cwd(), '.claude');
  return path.join(dir, 'settings.json');
}

function skillDir(scope) {
  const dir = scope === 'user' ? path.join(os.homedir(), '.claude') : path.join(process.cwd(), '.claude');
  return path.join(dir, 'skills', 'askonce');
}

/**
 * Read settings.json without ever risking data loss. Distinguishes:
 *   - missing file  -> {exists:false, ok:true, data:{}}   (safe to create)
 *   - valid JSON    -> {exists:true,  ok:true, data:{...}} (safe to edit)
 *   - broken JSON   -> {exists:true,  ok:false, error}     (DO NOT overwrite)
 * The broken case is what prevents clobbering a user's hand-edited config.
 */
function readSettings(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (e) {
    return { exists: false, ok: true, data: {} };
  }
  if (!raw.trim()) return { exists: true, ok: true, data: {} };
  try {
    const data = JSON.parse(raw);
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
      return { exists: true, ok: false, error: 'top-level value is not a JSON object' };
    }
    return { exists: true, ok: true, data };
  } catch (e) {
    return { exists: true, ok: false, error: e.message };
  }
}

function badJsonMessage(file, error) {
  return [
    `refusing to touch ${file}:`,
    `it exists but is not valid JSON (${error}).`,
    'askonce will not overwrite it and risk losing your settings.',
    'Fix or remove that file, then re-run. A backup-and-recreate is your call, not ours.',
  ].join('\n  ');
}

function containsMarker(hookGroup) {
  return (hookGroup.hooks || []).some((h) => typeof h.command === 'string' && h.command.includes(MARKER));
}

function install(opts) {
  const scope = opts.scope === 'user' ? 'user' : 'project';
  const file = settingsPath(scope);

  const read = readSettings(file);
  if (read.exists && !read.ok) {
    return { ok: false, message: badJsonMessage(file, read.error) };
  }
  if (!fs.existsSync(SKILL_SRC)) {
    return { ok: false, message: `askonce install is broken: bundled skill not found at ${SKILL_SRC}. Reinstall askonce.` };
  }
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
  } catch (e) {
    return { ok: false, message: `cannot create ${path.dirname(file)}: ${e.message}` };
  }
  const settings = read.data;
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

  try {
    fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n', 'utf8');
  } catch (e) {
    return { ok: false, message: `cannot write ${file}: ${e.message}` };
  }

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
  const read = readSettings(file);
  if (!read.exists) return { ok: true, message: `nothing to remove (${file} does not exist)` };
  if (!read.ok) return { ok: false, message: badJsonMessage(file, read.error) };

  const settings = read.data;
  let changed = false;
  if (settings.hooks && typeof settings.hooks === 'object') {
    for (const evt of ['PreToolUse', 'UserPromptSubmit']) {
      if (Array.isArray(settings.hooks[evt])) {
        const before = settings.hooks[evt].length;
        settings.hooks[evt] = settings.hooks[evt].filter((g) => !containsMarker(g));
        if (settings.hooks[evt].length !== before) changed = true;
        if (!settings.hooks[evt].length) delete settings.hooks[evt];
      }
    }
    if (Object.keys(settings.hooks).length === 0) delete settings.hooks;
  }
  try {
    fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n', 'utf8');
  } catch (e) {
    return { ok: false, message: `cannot write ${file}: ${e.message}` };
  }
  try { fs.rmSync(skillDir(scope), { recursive: true, force: true }); } catch (e) {}
  return {
    ok: true,
    message: changed ? `Removed askonce hooks from ${file}` : `No askonce hooks found in ${file} (nothing to remove)`,
  };
}

function doctor(opts) {
  const scope = opts.scope === 'user' ? 'user' : 'project';
  const file = settingsPath(scope);
  const read = readSettings(file);
  if (read.exists && !read.ok) {
    return {
      ok: false,
      message: [
        `settings:        ${file}`,
        `parse error:     ${read.error}`,
        'askonce will refuse to modify this file until it is valid JSON.',
      ].join('\n  '),
    };
  }
  const settings = read.data;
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
