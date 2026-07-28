# askonce

**Approve once, then walk away.** askonce batches your AI coding agent's
permission prompts into a single, up-front approval, so you stop hammering "yes"
one command at a time.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)
![Tests](https://img.shields.io/badge/tests-78%20passing-brightgreen)

Built and verified for [Claude Code](https://claude.com/claude-code). Support for
other agents (Codex, Gemini CLI, opencode) is experimental, see
[Supported agents](#supported-agents).

---

## Setup (about 30 seconds)

**You need:** [Node.js](https://nodejs.org) 18 or newer, and Claude Code.

```sh
git clone https://github.com/stopyasir/askonce.git && cd askonce && ./install.sh
```

That is the whole setup. It:

1. installs the `askonce` command into `~/.local/bin` (no `sudo`), and
2. turns askonce on for Claude Code, globally, so it applies to every project.

Then **restart Claude Code** and just use it as normal. Check it anytime:

```sh
askonce doctor
```

> **`askonce: command not found`?** `~/.local/bin` is not on your `PATH`. The
> installer prints the exact line to add to your `~/.zshrc` / `~/.bashrc`; add it
> and open a new terminal.

> **If it ever gets in your way:** `askonce --disable` turns it off instantly
> everywhere (no restart), and `askonce --enable` turns it back on.

The default install only adds two hooks to your user `~/.claude/settings.json`
plus a small skill file. It does not touch your shell. Undo with `askonce disable`.

---

## What you get

Normally an AI agent stops to ask permission before each command and file edit,
one at a time, as it reaches them. Two problems: you cannot leave (even two
approvals minutes apart chain you to the desk), and the one that matters (a
`git push --force`) gets lost in the noise. askonce makes the agent look ahead,
collect what it needs, and ask you **once**, with dangerous operations flagged:

```
I'll need to:
  Commands:  npm install, npm test
  Files:     src/server.js, src/routes/*.js
  Dangerous: git push --force  (rewrites remote history)

  > Approve all
    Review one by one
    Deny
```

Approve once and it runs the whole task without interrupting you again.

---

## Modes

Pick the behavior that fits you. Switch any time (takes effect on the next
session):

```sh
askonce mode default       # the standard "ask once up front" (default)
askonce mode danger-only   # auto-approve everything; ask ONLY for dangerous ops
askonce mode enforce        # hard-block every action until you approve a batch
```

| Mode | What happens |
|------|--------------|
| **default** | The agent looks ahead and presents one approval picker (Approve all / Review one by one / Deny) at the start. Best for a normal "approve and walk away" flow. |
| **danger-only** | Safe operations run automatically with no prompt. Only dangerous operations (`rm -rf`, force pushes, writing secrets, ...) surface the same approval picker. Best if you mostly trust the agent and only want a gate on destructive actions. |
| **enforce** | The hook blocks the first action until you approve a batch via a single native prompt. The most reliable "approve once", it does not depend on the model cooperating. Best when you want a hard guarantee. |

`askonce mode` (no argument) shows the current mode.

---

## Turn it off (kill switch)

If askonce ever gets in your way, one command makes it completely inert, no
restart, no uninstall:

```sh
askonce --disable      # hooks go inert (your agent behaves normally)
askonce --enable       # turn it back on
```

It takes effect on the very next command.

---

## Supported agents

The engine is agent-agnostic; each adapter wires it into one agent.

| Agent | Status |
|-------|--------|
| **Claude Code** | Supported and verified (native `AskUserQuestion` picker). |
| **Codex** | Experimental, may not work (its model tends to ignore the up-front directive). |
| **Gemini CLI** | Experimental, built to spec, not verified live. |
| **opencode** | Experimental plugin. |
| **Aider / Cursor / others** | Optional `PATH` shim, gates dangerous shell commands only. |

The default setup (`./install.sh`) wires only Claude Code. Other agents are
opt-in: `askonce enable codex`, `askonce enable gemini`, etc. `./install.sh --all`
sets up every detected agent plus the shim.

> **The universal shell shim is opt-in** (`askonce enable shell-shim`) and is not
> part of `askonce enable`. It sits on your PATH and intercepts commands in every
> shell, so it can interfere with installers, your prompt, and launching your
> agent. It guards only a small set of destructive commands (`rm`, `dd`, `mkfs`,
> power-off). If it causes trouble, `askonce --disable`.

Why only Claude Code is "supported": askonce nudges the agent, via an injected
instruction, to collect its permissions and ask once. Claude Code's model follows
that reliably; others may not. `enforce` and `danger-only` modes lean on the hook
(deterministic) for their guarantees, so they hold up better across agents.

---

## The danger list

askonce ships a curated list of destructive operations that get flagged:
`rm -rf`, `git push --force`, `git reset --hard`, `dd`, `mkfs`, `sudo`,
`chmod -R`, `curl | sh`, destructive SQL, `terraform destroy`, writes to secret
paths (`.env`, `*.pem`, `.ssh/`), and more. Edit it with the wizard:

```sh
askonce setup
```

---

## Configuration

Config lives at `~/.config/askonce/config.json` (plain JSON, hand-editable):

```json
{
  "settings": { "autoApproveReadonly": true, "protectSecrets": true, "mode": "default" },
  "danger": {
    "commandPatterns": [ { "label": "rm -rf", "re": "\\brm\\s+..." } ],
    "protectedPaths": [ "**/.env", "**/*.pem", "**/.ssh/**" ]
  }
}
```

Per-turn approvals ("grants") live under `~/.local/state/askonce/grants/` and are
cleared at the start of every new request.

---

## Command reference

```
askonce enable [agent]    Turn askonce on for an agent (Claude Code by default).
askonce disable [agent]   Remove an agent's wiring.
askonce mode [name]       Show/set behavior: default | danger-only | enforce.
askonce enforce on|off    Shortcut for: mode enforce | mode default.
askonce --disable         Global kill switch: turn askonce fully OFF (instant).
askonce --enable          Turn it back on.
askonce setup             Interactive wizard to edit the danger list.
askonce doctor [agent]    Verify config and wiring.
askonce status            Show config, mode, and the current grant.
askonce list              List agent adapters (marks detected ones).
```

`install` / `uninstall` are aliases for `enable` / `disable`. Flags: `--project`
(this project only; default is global), `--all` (also set up the shim + all
detected agents).

---

## How it works

askonce is two pieces: an agent-agnostic core (`askonce` CLI, Node stdlib only,
zero dependencies) and adapters that wire it into an agent's hooks. For Claude
Code it installs a `UserPromptSubmit` hook (resets the per-turn grant and injects
the "ask once" directive) and a `PreToolUse` hook (auto-approves what you OK'd,
otherwise steps aside). What you approve is recorded as a per-turn grant, so the
rest of the task runs without prompts.

---

## Reliability and limits

- **The engine is deterministic.** The hooks fire every turn and tool call; once
  you approve, matching operations run with no further prompts. The safe-vs-
  dangerous split in `danger-only` and the hard block in `enforce` are enforced by
  the hook regardless of the model.
- **The up-front picker in `default` mode is model-driven.** Collecting approvals
  before starting relies on the agent following an injected instruction. Claude
  Code does this reliably; if you need a hard guarantee, use `enforce`.
- **askonce is not a sandbox.** It reduces prompt fatigue and surfaces dangerous
  operations; it is not a security boundary. Run untrusted agents in a container
  or VM if that is your threat model.

---

## Uninstall

```sh
askonce disable                 # remove hooks (and shell-profile line, if any)
rm -f ~/.local/bin/askonce      # or: npm uninstall -g askonce
rm -rf ~/.config/askonce ~/.local/state/askonce   # optional: wipe config + grants
```

Then restart Claude Code. (If you cloned the repo, delete the folder.)

---

## Contributing

Adapters live in `src/adapters/`. Tests use Node's built-in runner, no
dependencies:

```sh
node --test test/*.test.js
```

Please keep the project dependency-free. Fork tip: replace `stopyasir` in the
JSON files and `LICENSE` with your own handle/name.

---

## License

MIT. See [LICENSE](LICENSE).
