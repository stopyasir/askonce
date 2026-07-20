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

| Tier | What you get | Agents |
|------|--------------|--------|
| **Full** | Pre-flight assessment, one batch prompt with dangerous items flagged, Approve-all / Review-one-by-one / Deny, per-turn grant. | Claude Code |
| **Native gate** (experimental) | Real interception + "approve and remember," without the pre-flight list. | opencode |
| **Universal shim** | A `PATH` command-shim that gates dangerous shell commands. Works with any agent that shells out. Does not see in-process file edits or MCP calls. | Aider, Codex CLI, Gemini CLI, Cursor CLI, and anything else |

The "assess and list everything up front" experience needs the model's
cooperation, which is why it is Claude-Code-first. The shim still removes the
repetitive prompting everywhere else by only stopping for genuinely dangerous
commands and remembering your answer for the shell session.

## Install

### Option A: npm (recommended)

```sh
npm install -g askonce
askonce install claude-code     # wire up Claude Code (project scope)
```

### Option B: from a clone (no npm global)

```sh
git clone https://github.com/YOUR_USERNAME/askonce.git
cd askonce
./install.sh claude-code        # links the CLI into ~/.local/bin and wires Claude Code
```

### Option C: Claude Code plugin

Add the marketplace and install the plugin (the plugin's hooks call the
`askonce` CLI, so install it via Option A or B first):

```
/plugin marketplace add YOUR_USERNAME/askonce
/plugin install askonce@askonce
```

Then **restart Claude Code** so it loads the hooks.

## Quick start (Claude Code)

```sh
askonce install claude-code     # writes hooks + installs the skill
askonce setup                   # optional: review/edit the danger list
askonce doctor                  # verify wiring
# restart Claude Code
```

That is it. On your next request, the agent will present one batch of
permissions instead of prompting per call.

## Other agents

```sh
askonce install shell-shim      # universal: gates dangerous shell commands for any agent
askonce install opencode        # experimental native plugin
askonce install aider           # (uses the universal shell shim)
```

For the shell shim, add its directory to your PATH as printed by the installer,
then reload your shell. Safe commands run untouched; dangerous ones ask once and
can be approved for the whole shell session.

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
askonce setup             Interactive wizard (danger list + adapters)
askonce install <agent>   Wire up an agent (claude-code | shell-shim | opencode | aider | codex | gemini | cursor)
askonce doctor [agent]    Verify config + adapter wiring
askonce status            Show config + the current turn's grant
askonce list              List available adapters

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
