'use strict';
/**
 * Gemini CLI adapter (native, beta). Gemini has hooks (v0.26.0+) in
 * settings.json, but with different names/format than Claude Code:
 *   BeforeTool  -> askonce check --format gemini   (decision: "allow")
 *   BeforeAgent -> askonce reset --agent gemini     (additionalContext directive)
 *
 * Gemini has no picker tool, so approval is surfaced through Gemini's own native
 * approval prompt via `askonce confirm` (the shared pickerless directive).
 *
 * NOTE: built to Gemini's documented hook spec (geminicli.com/docs/hooks).
 * Not run against a live Gemini here. One thing is genuinely unverified: whether
 * a BeforeTool `decision: "allow"` bypasses Gemini's own confirmation prompt. If
 * it does not, askonce can flag/deny on Gemini but cannot go silent after
 * approval. Test and report. Hooks are written into settings.json (shared with
 * other Gemini config), so we merge carefully and never clobber.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');

const BIN = path.resolve(__dirname, '..', '..', 'bin', 'askonce.js');
const NODE = process.execPath;
const MARKER = 'askonce';

const q = (s) => `"${s}"`;
const checkCmd = () => `${q(NODE)} ${q(BIN)} check --format gemini`;
const resetCmd = () => `${q(NODE)} ${q(BIN)} reset --agent gemini`;

function settingsPath(scope) {
  const dir = scope === 'project' ? path.join(process.cwd(), '.gemini') : path.join(os.homedir(), '.gemini');
  return path.join(dir, 'settings.json');
}

function readSettings(file) {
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
  const file = settingsPath(scope);
  const read = readSettings(file);
  if (read.exists && !read.ok) return { ok: false, message: badJson(file, read.error) };

  try { fs.mkdirSync(path.dirname(file), { recursive: true }); }
  catch (e) { return { ok: false, message: `cannot create ${path.dirname(file)}: ${e.message}` }; }

  const data = read.data; // preserves all existing Gemini settings
  data.hooks = data.hooks || {};
  data.hooks.BeforeTool = (data.hooks.BeforeTool || []).filter((g) => !hasMarker(g));
  data.hooks.BeforeTool.push({ matcher: '.*', hooks: [{ type: 'command', command: checkCmd() }] });
  data.hooks.BeforeAgent = (data.hooks.BeforeAgent || []).filter((g) => !hasMarker(g));
  data.hooks.BeforeAgent.push({ hooks: [{ type: 'command', command: resetCmd() }] });

  try { fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8'); }
  catch (e) { return { ok: false, message: `cannot write ${file}: ${e.message}` }; }

  return { ok: true, message: `Gemini wired (${scope}) in ${file}. Restart Gemini CLI to load hooks.` };
}

function uninstall(opts) {
  const scope = opts.scope === 'project' ? 'project' : 'user';
  const file = settingsPath(scope);
  const read = readSettings(file);
  if (!read.exists) return { ok: true, message: `nothing to remove (${file} does not exist)` };
  if (!read.ok) return { ok: false, message: badJson(file, read.error) };

  const data = read.data;
  let changed = false;
  if (data.hooks && typeof data.hooks === 'object') {
    for (const evt of ['BeforeTool', 'BeforeAgent']) {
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
  return { ok: true, message: changed ? `Removed askonce hooks from ${file}` : `No askonce hooks found in ${file}` };
}

function doctor(opts) {
  const scope = opts.scope === 'project' ? 'project' : 'user';
  const file = settingsPath(scope);
  const read = readSettings(file);
  if (read.exists && !read.ok) {
    return { ok: false, message: [`settings:        ${file}`, `parse error:     ${read.error}`].join('\n  ') };
  }
  const data = read.data;
  const has = (evt) => Array.isArray(data.hooks && data.hooks[evt]) && data.hooks[evt].some(hasMarker);
  const binOk = fs.existsSync(BIN);
  return {
    ok: has('BeforeTool') && has('BeforeAgent') && binOk,
    message: [
      `settings:        ${file}`,
      `BeforeTool hook: ${has('BeforeTool') ? 'yes' : 'MISSING'}`,
      `BeforeAgent hook:${has('BeforeAgent') ? 'yes' : 'MISSING'}`,
      `bin resolvable:  ${binOk ? 'yes' : 'MISSING'}`,
    ].join('\n  '),
  };
}

module.exports = {
  tier: 'experimental (may not work)',
  summary: 'Gemini CLI hooks; built to spec but not verified on a live install. See README.',
  install,
  uninstall,
  doctor,
};
