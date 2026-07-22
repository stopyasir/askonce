'use strict';
/**
 * Config load/save + the curated default danger list.
 *
 * The danger list is the heart of the "flag the scary stuff" behaviour. It is
 * intentionally conservative and fully user-editable via `askonce setup`.
 * Two kinds of rules:
 *   - commandPatterns: regexes matched (case-insensitively) against a shell
 *     command string. A match means "this shell command is destructive".
 *   - protectedPaths:  globs matched against a file path. A match means
 *     "writing/editing here is sensitive" (secrets, keys, VCS internals).
 */
const fs = require('fs');
const path = require('path');
const { configFile, configDir } = require('./paths');

const CONFIG_VERSION = 1;

// Curated defaults. Each command pattern carries a human label so the wizard
// and the batch prompt can explain *why* something is flagged.
const DEFAULT_DANGER_COMMANDS = [
  { label: 'Recursive/forced file removal (rm -rf)', re: '\\brm\\s+(-[a-ce-qs-z]*[rf][a-z]*|--recursive|--force|-[a-z]*R)' },
  { label: 'Remove directory (rmdir)', re: '\\brmdir\\b' },
  { label: 'Force git push (rewrites remote history)', re: '\\bgit\\s+push\\b[^\\n]*(--force(?!-with-lease)|\\s-f\\b)' },
  { label: 'git reset --hard (discards local changes)', re: '\\bgit\\s+reset\\s+--hard\\b' },
  { label: 'git clean -f (deletes untracked files)', re: '\\bgit\\s+clean\\b[^\\n]*-[a-z]*f' },
  { label: 'Force-delete git branch (git branch -D)', re: '\\bgit\\s+branch\\s+-[a-zA-Z]*D' },
  { label: 'Low-level disk write (dd)', re: '\\bdd\\b[^\\n]*\\bof=' },
  { label: 'Format a filesystem (mkfs)', re: '\\bmkfs\\b' },
  { label: 'Write to a raw device (/dev/sd*, /dev/disk*)', re: '>\\s*/dev/(sd|disk|nvme|rdisk)' },
  { label: 'Power control (shutdown/reboot/halt)', re: '\\b(shutdown|reboot|halt|poweroff)\\b' },
  { label: 'Run as root (sudo)', re: '\\bsudo\\b' },
  { label: 'Recursive permission change (chmod -R)', re: '\\bchmod\\s+-[a-z]*R' },
  { label: 'Recursive ownership change (chown -R)', re: '\\bchown\\s+-[a-z]*R' },
  { label: 'Mass process kill (killall / kill -9)', re: '\\b(killall\\b|kill\\s+-9|kill\\s+-KILL)' },
  { label: 'Pipe network content into a shell (curl|sh)', re: '\\b(curl|wget|fetch)\\b[^|\\n]*\\|\\s*(sudo\\s+)?(sh|bash|zsh|fish|python[0-9.]*|node)\\b' },
  { label: 'Pipe network content into a shell (iwr|iex)', re: '\\b(iwr|Invoke-WebRequest|Invoke-Expression|iex)\\b' },
  { label: 'Publish a package (npm/yarn/pnpm publish)', re: '\\b(npm|yarn|pnpm)\\s+publish\\b' },
  { label: 'Push a container image (docker push)', re: '\\bdocker\\s+(push|rmi|system\\s+prune)\\b' },
  { label: 'Destructive SQL (DROP/TRUNCATE/DELETE)', re: '\\b(DROP\\s+(TABLE|DATABASE|SCHEMA)|TRUNCATE\\s+TABLE|DELETE\\s+FROM)\\b' },
  { label: 'Terraform/infra destroy', re: '\\b(terraform|tofu)\\s+destroy\\b|\\bkubectl\\s+delete\\b' },
  { label: 'History/secret rewrite (git filter-branch)', re: '\\bgit\\s+filter-branch\\b|\\bgit\\s+filter-repo\\b' },
];

// Globs that mark a path as sensitive to write to.
const DEFAULT_PROTECTED_PATHS = [
  '**/.env', '**/.env.*',
  '**/*.pem', '**/*.key', '**/*.p12', '**/*.pfx',
  '**/id_rsa*', '**/id_ed25519*', '**/.ssh/**',
  '**/.aws/**', '**/.gnupg/**', '**/.gcloud/**', '**/.kube/config',
  '**/credentials', '**/credentials.*', '**/*secret*',
  '**/.git/**',
];

function defaults() {
  return {
    version: CONFIG_VERSION,
    settings: {
      // Read-only operations (Read/Grep/Glob/LS/WebSearch) never prompt.
      autoApproveReadonly: true,
      // Treat writes to protectedPaths as dangerous (surfaced in the batch).
      protectSecrets: true,
      // Behavior mode (see src/core/decide.js):
      //   'default'     - nudge the model to batch-approve up front (best-effort).
      //   'enforce'     - BLOCK any action until the user approves a batch via
      //                   `askonce confirm` (deterministic "ask once").
      //   'danger-only' - auto-approve everything except dangerous ops, which prompt.
      mode: 'default',
    },
    danger: {
      commandPatterns: DEFAULT_DANGER_COMMANDS.map((d) => ({ ...d })),
      protectedPaths: [...DEFAULT_PROTECTED_PATHS],
    },
  };
}

function load() {
  const file = configFile();
  let cfg;
  try {
    cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    return defaults();
  }
  // Shallow-merge so upgrades keep new default keys the user's file lacks.
  const base = defaults();
  const settings = { ...base.settings, ...(cfg.settings || {}) };
  // Back-compat: an older config with the boolean `enforce` flag maps to mode.
  if (settings.enforce === true && (!cfg.settings || cfg.settings.mode === undefined)) {
    settings.mode = 'enforce';
  }
  delete settings.enforce;
  return {
    version: cfg.version || base.version,
    settings,
    danger: {
      commandPatterns: Array.isArray(cfg.danger && cfg.danger.commandPatterns)
        ? cfg.danger.commandPatterns
        : base.danger.commandPatterns,
      protectedPaths: Array.isArray(cfg.danger && cfg.danger.protectedPaths)
        ? cfg.danger.protectedPaths
        : base.danger.protectedPaths,
    },
  };
}

function save(cfg) {
  fs.mkdirSync(configDir(), { recursive: true });
  fs.writeFileSync(configFile(), JSON.stringify(cfg, null, 2) + '\n', 'utf8');
  return configFile();
}

// Create the config file on first run so users have something to edit.
function ensure() {
  if (!fs.existsSync(configFile())) return save(defaults());
  return configFile();
}

module.exports = {
  CONFIG_VERSION,
  defaults,
  load,
  save,
  ensure,
  DEFAULT_DANGER_COMMANDS,
  DEFAULT_PROTECTED_PATHS,
};
