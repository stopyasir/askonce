'use strict';
/**
 * Normalize a tool invocation into a single "operation descriptor" the rest of
 * the engine reasons about. This is the seam that keeps the core agent-agnostic:
 * every adapter converts its agent's native tool event into {tool_name,
 * tool_input} and hands it here.
 */
const { classifyCommand, isProtectedPath } = require('./danger');

// Tool names across agents (Claude Code PascalCase, Gemini/Codex snake_case).
// Shell/command execution:
const BASH_TOOLS = new Set([
  'Bash', 'shell', 'run_shell_command', 'exec', 'local_shell', 'shell_command', 'execute_command',
]);
// Read-only operations that are safe to auto-approve:
const READONLY_TOOLS = new Set([
  'Read', 'Glob', 'Grep', 'LS', 'NotebookRead', 'WebSearch', 'TodoWrite',
  'read_file', 'read_many_files', 'list_directory', 'glob', 'search_file_content',
  'google_web_search', 'grep',
]);
// File create/edit/write:
const EDIT_TOOLS = new Set([
  'Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'Update',
  'write_file', 'replace', 'edit_file', 'apply_patch', 'create_file',
]);
const WEB_TOOLS = new Set(['WebFetch', 'web_fetch']);
// Communication / planning tools: never actions that need approval. They must
// stay allowed even in enforce mode, or the model could not ask you anything.
const META_TOOLS = new Set(['AskUserQuestion', 'ExitPlanMode', 'update_plan', 'TodoWrite']);

function firstString(obj, keys) {
  for (const k of keys) {
    if (obj && typeof obj[k] === 'string' && obj[k].length) return obj[k];
  }
  return undefined;
}

/**
 * @param {string} toolName
 * @param {object} toolInput
 * @param {object} config
 * @returns operation descriptor
 */
function classify(toolName, toolInput, config) {
  toolInput = toolInput || {};
  const op = {
    tool: toolName,
    kind: 'other',
    summary: toolName,
    readonly: false,
    dangerous: false,
    reasons: [],
  };

  if (META_TOOLS.has(toolName)) {
    op.kind = 'meta';
    op.readonly = true;
    op.summary = toolName;
    return op;
  }

  if (BASH_TOOLS.has(toolName)) {
    const command = firstString(toolInput, ['command', 'cmd', 'script', 'commandLine']) || '';
    op.kind = 'bash';
    op.command = command;
    op.summary = command ? `$ ${command}` : 'shell command';
    const c = classifyCommand(command, config);
    op.dangerous = c.dangerous;
    op.reasons = c.reasons;
    return op;
  }

  if (EDIT_TOOLS.has(toolName)) {
    const p = firstString(toolInput, ['file_path', 'path', 'notebook_path', 'filePath', 'absolute_path']);
    op.kind = 'edit';
    op.path = p;
    op.summary = `edit ${p || '(file)'}`;
    const prot = isProtectedPath(p, config);
    op.dangerous = prot.dangerous;
    op.reasons = prot.reasons;
    return op;
  }

  if (READONLY_TOOLS.has(toolName)) {
    op.kind = toolName === 'WebSearch' ? 'web' : 'read';
    op.readonly = true;
    op.summary = `${toolName.toLowerCase()}`;
    return op;
  }

  if (WEB_TOOLS.has(toolName)) {
    op.kind = 'web';
    op.url = firstString(toolInput, ['url', 'prompt']);
    op.summary = `fetch ${op.url || '(url)'}`;
    return op;
  }

  if (/^mcp__/.test(toolName)) {
    op.kind = 'mcp';
    op.summary = `mcp: ${toolName.replace(/^mcp__/, '')}`;
    return op;
  }

  return op;
}

// Convenience for the shell shim: build a bash op straight from a command.
function classifyBash(command, config) {
  return classify('Bash', { command }, config);
}

module.exports = { classify, classifyBash, READONLY_TOOLS, EDIT_TOOLS };
