# askonce

**Approve once, then walk away.** askonce batches your AI coding agent's
permission prompts into a single, up-front approval, so you are not chained to
your desk clicking "yes" one command at a time.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)
![Tests](https://img.shields.io/badge/tests-72%20passing-brightgreen)

> **v1 is built and verified for [Claude Code](https://claude.com/claude-code).**
> Adapters for Codex, Gemini CLI, and others exist but are **experimental** (see
> [Supported agents](#supported-agents)). If you use Claude Code, this works for
> you today.

---

## Contents

- [Why askonce](#why-askonce)
- [Install (easiest way)](#install)
- [Using it](#using-it)
- [Supported agents](#supported-agents)
- [The danger list](#the-danger-list)
- [Configuration](#configuration)
- [Command reference](#command-reference)
- [How it works](#how-it-works)
- [Reliability and limits](#reliability-and-limits)
- [Enforce mode](#enforce-mode)
- [Danger-only mode](#danger-only-mode)
- [Uninstall](#uninstall)
- [Contributing](#contributing)
- [Forking](#forking)
- [License](#license)

---

## Why askonce

When an AI coding agent works on a real task, it stops to ask your permission
before each shell command, file edit, or tool call, **one at a time, as it
reaches them**. That causes two problems:

1. **You cannot leave.** Even two approvals defeat the purpose if the second only
   comes up three minutes in. You end up babysitting the agent.
2. **The dangerous one hides.** You approve so many prompts in a row that the one
   that actually matters (a `git push --force`, an `rm -rf`) slips by unread.

askonce fixes both. It makes the agent **look ahead over the whole task, collect
everything that needs approval, and ask you once at the very start**, with the
dangerous operations clearly flagged. You approve once and walk away while it
works.

Here is the single prompt you get instead of a dozen:

```
I'll need to:
  Commands:  npm install, npm test
  Files:     src/server.js, src/routes/*.js
  Dangerous: git push --force  (rewrites remote history)

  > Approve all
    Review one by one
    Deny
```

---

## Install

**Prerequisites:** [Node.js](https://nodejs.org) 18 or newer, and Claude Code.

### Easiest: one line

```sh
git clone https://github.com/stopyasir/askonce.git && cd askonce && ./install.sh
```

That is the whole setup. It:

1. installs the `askonce` command into `~/.local/bin` (no `sudo`), and
2. wires askonce into Claude Code globally, so it applies to **every** project.

Then **restart Claude Code** and just use it. Verify anytime with:

```sh
askonce doctor
```

> If your shell says `askonce: command not found` afterward, `~/.local/bin` is not
> on your `PATH`. The installer prints the exact line to add to your `~/.zshrc` or
> `~/.bashrc`; add it and open a new terminal.

The default install touches only your user `~/.claude/settings.json` (adds two
hooks) and adds a small skill file. It does **not** modify your shell profile.
Everything is reversible with `askonce disable`.

### Via npm

Once published to npm:

```sh
npm install -g askonce
askonce enable claude-code
```

### Also set up other agents (optional, experimental)

```sh
./install.sh --all        # every agent detected + the universal shell shim
# or, individually:
askonce enable codex
askonce enable gemini
```

---

## Using it

There is nothing new to learn: **use Claude Code exactly as before.**

On any task that needs two or more approvals (or even a single one that would
only come up partway through), Claude now presents **one** prompt at the start
listing everything it plans to do, with dangerous items flagged, and three
choices:

- **Approve all**, it does the whole task with no further prompts.
- **Review one by one**, step through each operation and approve or deny it.
- **Deny**, it stops and replans with you.

If a task needs just one approval and it is the very first thing, askonce stays
out of the way and lets Claude's normal single prompt handle it. No pointless
ceremony.

Try it:

> "Create a small landing page with index.html, style.css and script.js, then run
> npm init -y."

You approve once up front, then it builds everything.

---

## Supported agents

The engine (batching, danger-flagging, per-turn grant) is agent-agnostic; each
adapter wires it into one agent. Here is the blunt, honest status:

| Agent | Status | Notes |
|-------|--------|-------|
| **Claude Code** | ✅ **Supported** | Native `AskUserQuestion` picker. This is what v1 targets and where it is verified. |
| **Codex** | 🧪 Experimental, may not work | Hooks wire correctly, but Codex's model tends to ignore the up-front directive and prompt one-by-one anyway (observed via its hook log). |
| **Gemini CLI** | 🧪 Experimental, may not work | Built to Gemini's documented hook spec; not verified on a live install. |
| **opencode** | 🧪 Experimental | Plugin that blocks dangerous shell commands. |
| **Aider, Cursor, others** | ⚠️ Shell commands only | Universal `PATH` shim; gates dangerous shell commands, no batch prompt. |

**Why only Claude Code is "supported":** askonce works by injecting an
instruction each turn that asks the agent to collect its permissions and ask once
up front. It cannot *force* this; whether it happens depends on the model
following that instruction. Claude Code's model does so reliably. Other models
(Codex's, for example) frequently ignore it and fall back to their own
one-prompt-at-a-time behavior. If you need it to be deterministic on any agent,
turn on [enforce mode](#enforce-mode), which blocks actions until you approve.

---

## The danger list

askonce ships a conservative, curated list of destructive operations that get
flagged (and, in the shim, gated): `rm -rf`, `git push --force`,
`git reset --hard`, `dd`, `mkfs`, `sudo`, `chmod -R`, `curl | sh`, destructive
SQL, `terraform destroy`, writes to secret paths (`.env`, `*.pem`, `.ssh/`), and
more. It is entirely yours to edit with the interactive wizard:

```sh
askonce setup
```

The wizard is a plain numbered menu: view, add, or remove command patterns and
protected paths, toggle read-only auto-approval, or reset to defaults.

---

## Configuration

Config lives at `~/.config/askonce/config.json` (respects `$XDG_CONFIG_HOME`) and
is plain JSON you can hand-edit:

```json
{
  "settings": { "autoApproveReadonly": true, "protectSecrets": true },
  "danger": {
    "commandPatterns": [ { "label": "rm -rf", "re": "\\brm\\s+..." } ],
    "protectedPaths": [ "**/.env", "**/*.pem", "**/.ssh/**" ]
  }
}
```

Per-turn approvals ("grants") are stored under `~/.local/state/askonce/grants/`
and cleared at the start of every new request, so an approval never outlives the
task it was for.

---

## Command reference

```
askonce enable [agent]    Turn askonce on (global by default). No agent = auto-detect + set up all.
askonce disable [agent]   Turn askonce off (undo enable).
askonce setup             Interactive wizard to edit the danger list.
askonce doctor [agent]    Verify config and wiring.
askonce status            Show config and the current turn's grant.
askonce list              List available agent adapters (marks detected ones).

Flags:  --project (this project only; default is global)   --all (enable installs everything)

Engine commands (normally invoked by hooks, not by hand):
askonce check             Decide allow/ask for a tool call (reads hook JSON on stdin).
askonce grant             Record an approval:  --approve-all | --bash "<cmd>" | --edit "<glob>" | --tool <name>
askonce confirm           Approval gate for pickerless agents (records batch approval when approved).
askonce reset             Clear the current turn's grant.
```

`install` / `uninstall` still work as aliases for `enable` / `disable`.

---

## How it works

askonce is two pieces:

1. **An agent-agnostic core** (the `askonce` CLI): the danger list, the per-turn
   grant store, and the allow/ask decision logic. Node.js, standard library only,
   zero third-party dependencies.
2. **Adapters** that wire that core into an agent using its hook system.

For Claude Code it installs two hooks:

- **`UserPromptSubmit`**: at the start of every request it clears the previous
  grant and injects the directive that tells Claude to assess the whole task and
  ask once up front.
- **`PreToolUse`**: before each tool call it runs `askonce check`. If the
  operation is covered by your approval, it auto-approves silently; otherwise it
  steps aside and lets Claude's normal prompt appear.

When you approve the batch, askonce records a grant for that turn, and every
matching operation runs with no further prompts until your next message.

---

## Reliability and limits

- **The engine is deterministic.** The hooks fire every turn and every tool call;
  once you approve, matching operations run with no further prompts. Guaranteed.
- **By default, the up-front batch is a strong nudge, not a hard guarantee.**
  Collecting approvals before starting requires the model to follow an injected
  instruction. Claude Code does this reliably; other agents may not (see
  [Supported agents](#supported-agents)). If you want a hard guarantee, turn on
  [enforce mode](#enforce-mode).
- **askonce is not a sandbox.** It reduces prompt fatigue and surfaces dangerous
  operations. It is not a security boundary; run untrusted agents in a container
  or VM if that is your threat model. The universal shim only sees shell commands,
  not in-process file edits or MCP calls.

---

## Enforce mode

By default askonce *nudges* the model to ask once. If the model ignores the
nudge (some do, especially non-Claude agents), you fall back to normal
one-at-a-time prompts. **Enforce mode makes it deterministic:**

```sh
askonce enforce on      # turn it on   (askonce enforce off to revert)
```

With it on, the hook **blocks** any un-approved action and tells the model it
must get your approval first. The model cannot make progress without it, so it
runs `askonce confirm`, you approve **once** through your agent's native prompt,
and everything after runs untouched. It does not rely on the model volunteering
the batch.

Trade-offs:

- The first action is hard-stopped until you approve (by design).
- The single approval comes via the native prompt (for one `askonce confirm`
  step), not the `AskUserQuestion` picker, because that is the part the model
  cannot fake. A model cannot self-approve: only your response to the native
  prompt records a valid grant.
- It is per-turn: each new request asks once, then goes quiet.

Enforce mode reads a config flag, so no re-wiring is needed. Just
`askonce enforce on` and restart your agent.

---

## Danger-only mode

If you would rather the agent just run freely and only stop you for something
destructive, switch to danger-only mode:

```sh
askonce mode danger-only     # (askonce mode default to switch back)
```

In this mode askonce **auto-approves every operation except those on the
[danger list](#the-danger-list)** (`rm -rf`, `git push --force`, writes to
secret paths, and so on). For the dangerous ones you get the **same approval
picker** you'd use normally (Approve all / Review one by one / Deny), just
limited to the dangerous operations. You walk away and are asked **only** when
something destructive is about to happen; everything safe just runs.

The safe-vs-dangerous split is enforced by the hook (deterministic), so safe
operations never prompt regardless of what the model does. Surfacing the picker
for the dangerous ones is model-driven like the default mode; if the model
skips it, the hook still falls back to your agent's native approve/deny prompt,
so a dangerous operation is never run silently. It reads a config flag, so no
re-wiring is needed, just set it and restart your agent.

---

## Turn it off instantly (kill switch)

If askonce ever gets in your way, one command makes it completely inert
everywhere, no restart, no uninstall:

```sh
askonce --disable      # hooks go inert (your agent behaves normally); shim passes through
askonce --enable       # turn it back on
```

`--disable` is read live by the hooks and checked by the shim before it does
anything, so it takes effect on the very next command.

> The universal shell shim is **opt-in** (`askonce enable shell-shim`) and is
> **not** installed by the normal `askonce enable`. It sits on your PATH and
> intercepts commands in every shell, so it can interfere with installers, your
> shell prompt, and even launching your agent. It now guards only a small set of
> destructive commands (`rm`, `dd`, `mkfs`, power-off, ...), not everyday tools
> like `git`/`npm`/`sudo`. If it causes trouble, `askonce --disable` or
> `askonce disable shell-shim`.

## Uninstall

```sh
askonce disable                 # removes hooks (and shell-profile line, if any)
rm -f ~/.local/bin/askonce      # or: npm uninstall -g askonce
rm -rf ~/.config/askonce ~/.local/state/askonce   # optional: wipe config + grants
```

Then restart Claude Code. If you installed from a clone, delete the cloned folder.

---

## Contributing

Adapters live in `src/adapters/`. To add one, export `{ tier, summary, install,
uninstall, doctor }` and register it in `src/adapters/index.js`. If the agent has
a real tool-interception hook, wire it to `askonce check`; if not, delegate to the
shell shim.

Tests use Node's built-in runner, no dependencies:

```sh
node --test test/*.test.js
```

Please keep the project dependency-free. To debug an agent's hook behavior, run it
with `ASKONCE_LOG=/tmp/askonce.log` to capture exactly what the agent sends.

---

## Forking

If you fork this project, point the repo URLs and author fields at your own
account. One command does it (replace `your-handle` with your GitHub username):

```sh
grep -rl 'stopyasir' . --include='*.json' --include='*.md' | xargs sed -i '' 's/stopyasir/your-handle/g'
```

(On Linux, use `sed -i` without the `''`.) Also update the copyright name in
`LICENSE`.

---

## License

MIT. See [LICENSE](LICENSE).
