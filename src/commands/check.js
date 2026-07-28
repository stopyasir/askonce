'use strict';
/**
 * `askonce check`: the enforcement query every adapter calls.
 *
 * Two input styles:
 *  1. Hook mode: a full hook JSON payload on stdin (Claude Code style) with
 *     tool_name / tool_input / session_id / cwd / permission_mode.
 *  2. Flag mode: --kind bash --command "..."   (used by the shell shim/tests).
 *
 * Two output styles (--format):
 *  - claude : print the exact PreToolUse hookSpecificOutput JSON.
 *  - plain  : print just the decision word (allow/ask/deny) for scripts/shims.
 */
const { load } = require('../core/config');
const { classify } = require('../core/classify');
const { decide, decideShim } = require('../core/decide');
const grantStore = require('../core/grant');
const { readStdin } = require('../core/io');

function keyFor(explicit, hookCwd) {
  return explicit || hookCwd || process.cwd();
}

function run(args) {
  if (args.log) process.env.ASKONCE_LOG = args.log; // bake-in debug target
  const format = args.format || 'plain';

  // Global kill switch: when disabled, behave as if askonce is not installed.
  // Hook formats emit nothing (the agent uses its own normal permission flow);
  // the shim's 'plain' format gets 'allow' so the command just runs.
  if (require('../core/killswitch').isDisabled()) {
    if (format === 'plain') process.stdout.write('allow\n');
    return 0;
  }

  const config = load();

  let toolName, toolInput, hookCwd, permissionMode;

  const stdinRaw = readStdin();
  if (stdinRaw && stdinRaw.trim().startsWith('{')) {
    let payload = {};
    try { payload = JSON.parse(stdinRaw); } catch (e) {}
    toolName = payload.tool_name;
    toolInput = payload.tool_input || {};
    hookCwd = payload.cwd;
    permissionMode = payload.permission_mode;
  } else {
    // flag mode
    const kind = args.kind || 'bash';
    toolName = kind === 'bash' ? 'Bash' : (args.tool || kind);
    if (kind === 'bash') toolInput = { command: args.command || args.payload || '' };
    else if (kind === 'edit') toolInput = { file_path: args.path || args.payload || '' };
    else toolInput = { url: args.payload };
  }

  // Modes where the host already grants everything -> nothing for us to do.
  if (permissionMode === 'bypassPermissions') {
    return emit(format, { decision: 'allow', reason: 'bypassPermissions mode' });
  }

  const op = classify(toolName, toolInput, config);
  const key = keyFor(args.key, hookCwd);
  const grant = grantStore.read(key);
  const result = args.shim ? decideShim(op, grant, config) : decide(op, grant, config);
  // Attach a little context for humans/tests.
  result.op = { kind: op.kind, summary: op.summary, dangerous: op.dangerous, reasons: op.reasons };
  require('../core/debuglog').log({ event: 'check', format, toolName, kind: op.kind, decision: result.decision, raw: stdinRaw });
  return emit(format, result);
}

function emit(format, result) {
  // 'claude' and 'hook' are the same wire format (Claude Code and Codex both use
  // hookSpecificOutput.permissionDecision).
  if (format === 'claude' || format === 'hook') {
    // 'allow' auto-approves; 'deny' blocks (enforce mode); 'ask' stays silent so
    // the agent shows its normal prompt.
    if (result.decision === 'allow' || result.decision === 'deny') {
      process.stdout.write(JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: result.decision,
          permissionDecisionReason: 'askonce: ' + result.reason,
        },
      }) + '\n');
    }
    return 0;
  }
  if (format === 'gemini') {
    // Gemini CLI BeforeTool uses a top-level `decision`. Speak up to allow or
    // deny; stay silent on 'ask' so Gemini's normal flow proceeds.
    if (result.decision === 'allow' || result.decision === 'deny') {
      process.stdout.write(JSON.stringify({ decision: result.decision, reason: 'askonce: ' + result.reason }) + '\n');
    }
    return 0;
  }
  if (format === 'json') {
    process.stdout.write(JSON.stringify(result) + '\n');
    return 0;
  }
  // plain
  process.stdout.write(result.decision + '\n');
  return 0;
}

module.exports = { run };
