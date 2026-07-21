# askonce

**Assess permissions up front, ask once, then stop the yes/yes/yes.**

`askonce` turns "approve every single tool call" into a single, informed
approval at the start of a task. Your AI coding agent works out everything it
will need, shows you one consolidated list (with dangerous operations flagged),
and asks once: **Approve all / Review one-by-one / Deny**. After you approve,
matching operations run without re-prompting for the rest of that turn.

Built for [Claude Code](https://claude.com/claude-code) with a full-fidelity
experience, plus a universal fallback that works with **any** CLI AI agent that
runs shell commands.

> Status: v0.1, MIT licensed. Replace the `YOUR_USERNAME` placeholders in
> `package.json`, `plugin.json`, and `.claude-plugin/marketplace.json` with your
> own before publishing.

---

## The problem

Agentic CLIs prompt you before each shell command, file edit, or tool call. For
a real task that is dozens of prompts. You end up hammering "yes" so fast that
the one prompt that actually mattered (the `git push --force`) slips by
unread. Batching approvals and *flagging the scary ones* fixes both problems at
once: fewer interruptions, and the dangerous item is the one thing you are asked
to look at.

## How it works

askonce is two pieces:

1. **An agent-agnostic core** (`askonce` CLI): the danger list, the per-turn
   grant store, and the allow/ask decision logic.
2. **Adapters** that wire that core into each agent using whatever hook or
   config surface the agent exposes.

Adapters are graded into honest fidelity tiers:

Each agent gets approval through *its own* native mechanism. The engine
(batching, danger-flagging, per-turn grant) is identical; only the approval UI
differs. Support is honest about what's verified:

| Agent | How approval is shown | Hook basis | Status |
|-------|-----------------------|-----------|--------|
| **Claude Code** | Native `AskUserQuestion` picker (Approve-all / Review / Deny) | `PreToolUse` + `UserPromptSubmit` | **Working, verified** |
| **Codex** | Codex's own keypress approval prompt (via `askonce confirm`) | `PreToolUse` + `UserPromptSubmit` | Beta (built to spec, not live-tested) |
| **Gemini CLI** | Gemini's own approval prompt (via `askonce confirm`) | `BeforeTool` + `BeforeAgent` | Beta (built to spec, not live-tested) |
| **opencode** | Blocks dangerous shell commands | plugin | Experimental |
| **Aider, Cursor CLI, others** | Dangerous shell commands gated | universal `PATH` shim | Works for shell commands only |

Honest scope: only agents with a Claude-Code-style hook system can get native
"approve once, then quiet" behavior. Agents without hooks fall back to the shim,
which only sees shell commands (not in-process edits or MCP calls). For the two
beta adapters, one thing is genuinely unverified until tested on a live install:
whether the agent's hook can auto-approve to suppress its own follow-up prompts.
Run with `ASKONCE_LOG=/tmp/askonce.log` to capture exactly what an agent sends
its hooks, which makes fixing any mismatch quick.

## How reliable is "ask once"?

The goal is that you start a task, approve everything **once at the start**, and
walk away, no coming back to the desk to answer a prompt that only appears three
minutes in. Timing is the point, not just the prompt count.

Be clear-eyed about how this works:

- **The engine is deterministic.** The hooks fire every turn and every tool call,
  and once you approve, matching operations run with no further prompts. Guaranteed.
- **The up-front batch is a strong nudge, not a hard guarantee.** Collecting every
  future permission into one prompt requires the model to look ahead over the whole
  task and ask before starting. askonce injects a firm directive telling it to do
  exactly that, and it's reliable for real multi-step tasks. But it is model-driven:
  a model can still decide to just run a single command and let the normal prompt
  handle it. askonce cannot force the model to pre-collect approvals.

If you need a hard guarantee rather than a nudge, that would require a blocking
gate (the hook refusing any un-approved action until you approve a batch). askonce
deliberately does not do that by default, to avoid getting in your way, but it is a
possible mode. Open an issue if you want it.

## Install

### Option A: npm (recommended)

```sh
npm install -g askonce
askonce enable                  # detect your agents and turn askonce on, globally
```

### Option B: from a clone (no npm global)

```sh
git clone https://github.com/YOUR_USERNAME/askonce.git
cd askonce
./install.sh                    # links the CLI into ~/.local/bin AND enables globally
```

### Option C: Claude Code plugin

Add the marketplace and install the plugin (the plugin's hooks call the
`askonce` CLI, so install it via Option A or B first):

```
/plugin marketplace add YOUR_USERNAME/askonce
/plugin install askonce@askonce
```

Then **restart Claude Code** so it loads the hooks.

## Quick start: set it once, forget it

```sh
askonce enable        # auto-detects installed agents, wires them GLOBALLY, sets up the shim
askonce doctor        # verify
# restart Claude Code / open a new terminal
```

`askonce enable` is a one-time thing. Because it wires into your **user** config
(`~/.claude/settings.json`) rather than a single project, it applies to every
session in every project from then on, with nothing more to do. On your next
request the agent presents one batch of permissions instead of prompting per
call. Undo everything at any time with `askonce disable`.

Want it in just one project instead of globally? `askonce enable claude-code --project`.

## Other agents

`askonce enable` (no argument) already sets up every agent it detects plus the
universal shim. To target one explicitly:

```sh
askonce enable codex            # native Codex hooks (approval via Codex's own prompt; beta)
askonce enable gemini           # native Gemini CLI hooks (approval via Gemini's own prompt; beta)
askonce enable shell-shim       # universal: gates dangerous shell commands for any agent
askonce enable opencode         # experimental native plugin
askonce enable aider            # (uses the universal shell shim)
```

`enable` adds the shim to your PATH (via your shell profile) automatically; pass
`--no-rc` to skip that and wire PATH yourself. Safe commands run untouched;
dangerous ones ask once and can be approved for the whole shell session.

## The danger list

The danger list decides what gets flagged (Claude Code) or gated (shim). It
ships with a conservative default set: `rm -rf`, `git push --force`,
`git reset --hard`, `dd`, `mkfs`, `sudo`, `chmod -R`, `curl | sh`, destructive
SQL, `terraform destroy`, writes to secret paths (`.env`, `*.pem`, `.ssh/`), and
more. Everything is yours to edit:

```sh
askonce setup
```

The wizard is a plain numbered menu: view, add, or remove command patterns and
protected-path globs, toggle read-only auto-approval, or reset to defaults.

## Configuration

Config lives at `~/.config/askonce/config.json` (or `$XDG_CONFIG_HOME`). It is
plain JSON you can hand-edit:

```json
{
  "settings": { "autoApproveReadonly": true, "protectSecrets": true },
  "danger": {
    "commandPatterns": [ { "label": "rm -rf", "re": "\\brm\\s+..." } ],
    "protectedPaths": [ "**/.env", "**/*.pem", "**/.ssh/**" ]
  }
}
```

Per-turn grants are stored under `~/.local/state/askonce/grants/` and cleared at
the start of every turn.

## Command reference

```
askonce enable [agent]    Turn askonce ON, global by default. No agent = auto-detect + set up everything.
askonce disable [agent]   Turn askonce OFF (undo enable)
askonce setup             Interactive wizard (edit the danger list)
askonce doctor [agent]    Verify config + adapter wiring
askonce status            Show config + the current turn's grant
askonce list              List available adapters (marks detected ones)

# flags: --project (this project only, default is global) | --no-rc (enable: skip shell-profile edit)
# install / uninstall remain as aliases for enable / disable.

# usually invoked by hooks/shims, not by hand:
askonce check             Decide allow/ask for a tool call (hook JSON on stdin)
askonce grant             Record approval: --approve-all | --bash "<cmd>" [--prefix] | --edit "<glob>" | --tool <name>
askonce reset             Clear the current turn's grant
```

## Security model and honest limitations

- **Grants are per-turn.** Claude Code's `UserPromptSubmit` hook clears the grant
  at the start of every request, so an approval never outlives the task it was
  for.
- **Dangerous operations are surfaced, not hidden.** In Claude Code they are
  flagged in the batch prompt; in the shim they are the only thing that stops
  execution. "Approve all" means you accepted the dangerous items you were shown.
- **askonce's own commands are auto-allowed** using a strict anchored pattern
  that rejects shell chaining, so recording a grant never itself triggers a
  prompt and cannot be used to smuggle in a second command.
- **The shim is Tier 3 for a reason.** It only sees shell commands. It cannot
  govern an agent's in-process file writes or MCP tool calls. For those, use a
  native adapter (Claude Code today).
- askonce reduces prompt fatigue. It is not a sandbox and not a substitute for
  running untrusted agents in a container or VM when that is warranted.

## Contributing

Adapters live in `src/adapters/`. To add one, export `{ tier, summary, install,
doctor }` and register it in `src/adapters/index.js`. If the agent has a real
tool-interception hook, wire it to `askonce check`. If not, delegate to the
shell shim via `src/adapters/generic-shim.js`. Tests use Node's built-in runner:

```sh
node --test
```

No third-party dependencies. Please keep it that way.

## License

MIT. See [LICENSE](LICENSE).
