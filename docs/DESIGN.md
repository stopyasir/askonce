# askonce design

This document records what askonce is, how it is built, and why. It doubles as
the design spec for the project.

## Goal

Replace per-tool-call permission fatigue in CLI AI agents with a single,
informed approval per task. The user asked for: assess what permissions a task
needs, list them, ask exactly once (Approve all / Review one-by-one / Deny), and
never bury a dangerous operation inside a bulk "yes". It must be usable by other
people and open source, and it should not be Claude-only.

## Decisions (from the brainstorming session)

1. **Suppression mechanism: a PreToolUse hook.** The model assesses and asks;
   approval is recorded to a grant file; a `PreToolUse` hook reads that grant and
   auto-approves matching calls so the native prompts never fire.
2. **Grant lifetime: per task/turn.** A `UserPromptSubmit` hook wipes the grant
   at the start of each request. This maps the lifetime exactly onto a user turn.
3. **Safety: front-loaded, not mid-task.** A user-editable danger list drives
   flagging. Dangerous operations are surfaced in the one batch prompt. Once the
   user approves all, everything they were shown runs (their explicit choice).
   The wizard lets users view, add, remove, and reset danger rules.
4. **Distribution: plugin + install script.** Primary path is npm plus
   `askonce install`, with a Claude Code plugin and a `./install.sh` fallback.
5. **Runtime: Node.js, standard library only.** Chosen because the target
   audience already runs Node-based agents, it installs with `npx`/`npm i -g`, it
   needs no compile step, and it has zero third-party dependencies. The shell
   shim is POSIX `sh` so command gating for other agents pays no Node startup
   cost until a decision is needed.
6. **Scope: agent-agnostic core plus adapters, many agents.** Claude Code is
   Tier 1 (full). A universal shell shim is Tier 3 (any agent). opencode is a
   Tier 2 experimental native plugin. Aider, Codex, Gemini, Cursor reduce to the
   shim.

## Architecture

```
+-------------------+        +----------------------------+
|   Adapters        |        |   Core (agent-agnostic)    |
|-------------------|        |----------------------------|
| claude-code (T1)  | -----> | classify  (tool -> op)     |
| shell-shim  (T3)  | -----> | danger    (is it risky?)   |
| opencode    (T2)  | -----> | grant     (per-turn state) |
| generic-shim(T3)  | -----> | decide    (allow/ask/deny) |
+-------------------+        | config    (danger list)    |
                             +----------------------------+
```

Every adapter converts its agent's tool event into `{tool_name, tool_input}` and
calls `askonce check`. The core is the single source of truth for decisions.

### Core modules (`src/core/`)

- `paths.js`: resolve config/state dirs (XDG, overridable via `ASKONCE_HOME`).
- `config.js`: load/save config and the curated default danger list.
- `danger.js`: classify a command or path as dangerous (pure functions).
- `classify.js`: normalize a tool invocation into an operation descriptor.
- `grant.js`: read/write/reset per-turn grants; match an op against a grant.
- `decide.js`: `decide()` (native) and `decideShim()` (shim) decision logic.
- `instruction.js`: the per-turn directive injected into the model.
- `io.js`: arg parsing and synchronous stdin read.

### Commands (`src/commands/`)

`check`, `grant`, `reset`, `status`, `setup`, `install`, `doctor`. The `bin`
entry (`bin/askonce.js`) is a thin dispatcher.

## Data flow: the Tier-1 turn (Claude Code)

1. User sends a request. `UserPromptSubmit` hook runs `askonce reset`: it clears
   the grant for this turn and injects the batch-permission directive as
   `additionalContext`.
2. The model assesses the task and presents ONE grouped list, flagging dangerous
   items. It asks: Approve all / Review one-by-one / Deny.
3. On approval the model runs `askonce grant --approve-all` (or per-item). This
   command is auto-allowed by the decision engine, so it does not prompt.
4. For each subsequent tool call, the `PreToolUse` hook runs
   `askonce check --format claude`. If the grant covers the op, it prints
   `permissionDecision: allow` and the call runs silently. Otherwise it prints
   nothing and Claude Code shows its normal prompt.

### Key resolution

Grants are keyed by the working directory. The `PreToolUse` hook, the
`UserPromptSubmit` reset, and the model's `askonce grant` call all see the same
cwd, so they agree on the key without needing a session id passed around.

## The decision engine

Native (`decide`):

```
askonce's own command      -> allow   (avoids chicken-and-egg on grant recording)
read-only op (configurable)-> allow
no grant                   -> ask
grant.approveAll           -> allow
op matches a grant entry   -> allow
otherwise                  -> ask     (never a guessed deny)
```

Shim (`decideShim`): only dangerous commands are gated. Safe commands always
pass; dangerous ones need `approveAll` or a match, else `ask` (the shim then
prompts on the TTY, or blocks if there is none).

## Safety properties

- Per-turn grants cannot outlive their task.
- Dangerous operations are always surfaced before approval.
- askonce self-commands are matched by a strict anchored regex that rejects
  shell chaining (`;`, `&&`, `|`, backticks, `$(`), so the auto-allow cannot be
  abused to run a second command.
- Invalid user-entered danger regexes are skipped, not fatal.
- Not a sandbox: the shim cannot see in-process edits or MCP calls; use a native
  adapter where that matters.

## Testing

Node's built-in `node --test`, zero dependencies. Coverage: danger
classification, path globbing, tool normalization, both decision paths, the
grant store, and an end-to-end CLI test that drives the real hook path (grant
then check returns an allow decision; reset clears it; read-only and
self-commands auto-allow; shim gates only dangerous commands). Tests are
hermetic via `ASKONCE_HOME`.

## Repo layout

```
bin/askonce.js                     CLI entry (dispatcher)
src/core/                          agent-agnostic engine
src/commands/                      subcommands
src/wizard/                        interactive TUI helper
src/adapters/                      per-agent wiring
shim/askonce-shim.sh               POSIX shim template
adapters/claude-code/plugin/       Claude Code plugin bundle (plugin.json, hooks, skill)
.claude-plugin/marketplace.json    marketplace entry
install.sh                         script fallback
test/                              node --test suite
docs/DESIGN.md                     this file
```

## Future work

- Verified native adapters for Gemini CLI, Codex CLI, and Aider as their hook
  surfaces are confirmed.
- Optional persistent (cross-session) grants behind a flag.
- A self-contained single-binary build (for example via Go or Node SEA) for
  users who do not have Node installed.
