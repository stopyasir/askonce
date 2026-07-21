'use strict';
/**
 * Codex CLI adapter (native). Codex's hook system mirrors Claude Code's:
 * PreToolUse can return hookSpecificOutput.permissionDecision "allow", and
 * UserPromptSubmit can return additionalContext. So we wire the same two hooks
 * into Codex's hooks.json:
 *   PreToolUse       -> askonce check --format hook   (auto-approves grants)
 *   UserPromptSubmit -> askonce reset --agent codex   (new turn + Codex directive)
 *
 * Codex has no picker tool, so the batch approval is surfaced through Codex's
 * OWN native approval prompt via the `askonce confirm` command (see the codex
 * directive in core/instruction.js).
 *
 * NOTE: built to Codex's documented hook spec (learn.chatgpt.com/docs/hooks).
 * It has not been run against a live Codex here; the tool-name matcher may need
 * adjusting once we see what Codex actually sends.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');

const BIN = path.resolve(__dirname, '..', '..', 'bin', 'askonce.js');
const NODE = process.execPath;
const MARKER = 'askonce';

const q = (s) => `"${s}"`;
const checkCmd = () => `${q(NODE)} ${q(BIN)} check --format hook`;
const resetCmd = () => `${q(NODE)} ${q(BIN)} reset --agent codex`;

function hooksPath(scope) {
  const dir = scope === 'project' ? path.join(process.cwd(), '.codex') : path.join(os.homedir(), '.codex');
  return path.join(dir, 'hooks.json');
}

// Same no-clobber contract as the Claude Code adapter.
function readHooks(file) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8'); } catch (e) { return { exists: false, ok: true, data: {} }; }
  if (!raw.trim()) return { exists: true, ok: true, data: {} };
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { exists: true, ok: false, error: 'top-level value is not a JSON object' };
    }
    return { exists: true, ok: true, data };
  } catch (e) {
    return { exists: true, ok: false, error: e.message };
  }
}

function badJson(file, error) {
  return [
    `refusing to touch ${file}:`,
    `it exists but is not valid JSON (${error}).`,
    'Fix or remove that file, then re-run. askonce will not overwrite it.',
  ].join('\n  ');
}

function hasMarker(group) {
  return (group.hooks || []).some((h) => typeof h.command === 'string' && h.command.includes(MARKER));
}

function install(opts) {
  const scope = opts.scope === 'project' ? 'project' : 'user';
  const file = hooksPath(scope);
  const read = readHooks(file);
  if (read.exists && !read.ok) return { ok: false, message: badJson(file, read.error) };

  try { fs.mkdirSync(path.dirname(file), { recursive: true }); }
  catch (e) { return { ok: false, message: `cannot create ${path.dirname(file)}: ${e.message}` }; }

  const data = read.data;
  data.hooks = data.hooks || {};
  // ".*" matches every tool name (Codex matchers are regex).
  data.hooks.PreToolUse = (data.hooks.PreToolUse || []).filter((g) => !hasMarker(g));
  data.hooks.PreToolUse.push({ matcher: '.*', hooks: [{ type: 'command', command: checkCmd() }] });
  data.hooks.UserPromptSubmit = (data.hooks.UserPromptSubmit || []).filter((g) => !hasMarker(g));
  data.hooks.UserPromptSubmit.push({ hooks: [{ type: 'command', command: resetCmd() }] });

  try { fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8'); }
  catch (e) { return { ok: false, message: `cannot write ${file}: ${e.message}` }; }

  return {
    ok: true,
    message: `Codex wired (${scope}) in ${file}. Restart Codex to load hooks.`,
  };
}

function uninstall(opts) {
  const scope = opts.scope === 'project' ? 'project' : 'user';
  const file = hooksPath(scope);
  const read = readHooks(file);
  if (!read.exists) return { ok: true, message: `nothing to remove (${file} does not exist)` };
  if (!read.ok) return { ok: false, message: badJson(file, read.error) };

  const data = read.data;
  let changed = false;
  if (data.hooks && typeof data.hooks === 'object') {
    for (const evt of ['PreToolUse', 'UserPromptSubmit']) {
      if (Array.isArray(data.hooks[evt])) {
        const before = data.hooks[evt].length;
        data.hooks[evt] = data.hooks[evt].filter((g) => !hasMarker(g));
        if (data.hooks[evt].length !== before) changed = true;
        if (!data.hooks[evt].length) delete data.hooks[evt];
      }
    }
    if (Object.keys(data.hooks).length === 0) delete data.hooks;
  }
  try { fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8'); }
  catch (e) { return { ok: false, message: `cannot write ${file}: ${e.message}` }; }
  return {
    ok: true,
    message: changed ? `Removed askonce hooks from ${file}` : `No askonce hooks found in ${file}`,
  };
}

function doctor(opts) {
  const scope = opts.scope === 'project' ? 'project' : 'user';
  const file = hooksPath(scope);
  const read = readHooks(file);
  if (read.exists && !read.ok) {
    return { ok: false, message: [`hooks:           ${file}`, `parse error:     ${read.error}`].join('\n  ') };
  }
  const data = read.data;
  const has = (evt) => Array.isArray(data.hooks && data.hooks[evt]) && data.hooks[evt].some(hasMarker);
  const binOk = fs.existsSync(BIN);
  return {
    ok: has('PreToolUse') && has('UserPromptSubmit') && binOk,
    message: [
      `hooks:           ${file}`,
      `PreToolUse hook: ${has('PreToolUse') ? 'yes' : 'MISSING'}`,
      `UserPromptSubmit:${has('UserPromptSubmit') ? 'yes' : 'MISSING'}`,
      `bin resolvable:  ${binOk ? 'yes' : 'MISSING'}`,
    ].join('\n  '),
  };
}

module.exports = {
  tier: 'experimental (may not work)',
  summary: 'Codex hooks wire, but Codex\'s model often ignores the batch directive. See README.',
  install,
  uninstall,
  doctor,
};
