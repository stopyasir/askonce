---
name: askonce
description: Batch-permission mode. Use at the START of every task that will run shell commands, edit files, or call tools/MCP servers. Assess all operations up front, present ONE consolidated approval prompt (flagging dangerous items), then proceed without repeated yes/no prompts.
---

# askonce: assess, ask once, then act

askonce replaces death-by-a-thousand-permission-prompts with a single, informed
approval at the start of a task. A `PreToolUse` hook auto-approves whatever the
user OKs, so you will not be re-prompted for approved operations this turn.

## The flow (do this before taking actions)

1. **Assess.** Think through the concrete operations the request will require:
   - shell commands (with the actual command lines you expect to run),
   - file creates/edits (which paths, roughly),
   - tool / MCP calls (which tools).
   Skip read-only steps (Read, Grep, Glob, LS, search). Those are auto-approved.

2. **Present ONE batch.** Show a single, grouped, readable list. For example:

   > I'll need to:
   > **Commands**
   > - `npm install`
   > - `npm test`
   > **File edits**
   > - `src/server.js`, `src/routes/*.js`
   > **⚠️ Dangerous**
   > - `git push --force` (rewrites remote history)
   >
   > Approve all / Review one-by-one / Deny?

   Flag anything on the danger list with ⚠️ and a one-line reason. Never bury a
   destructive operation in the middle of a list without calling it out.

3. **Record the decision:**
   - **Approve all** → run `askonce grant --approve-all`, then do the work with no
     further permission prompts.
   - **Review one-by-one** → walk the items; for each *yes*, record it:
     - command: `askonce grant --bash "npm test"` (add `--prefix` to approve a
       command prefix, e.g. approve all `git ` subcommands)
     - file glob: `askonce grant --edit "src/**"`
     - tool: `askonce grant --tool mcp__github__create_issue`
     Anything not recorded simply falls back to Claude Code's normal prompt.
   - **Deny** → do not grant anything; stop and replan with the user.

4. **Top-ups.** If a genuinely new, unforeseen need appears mid-task, do a short
   follow-up batch ask for just the new items. Do not silently expand scope.

## Notes

- The grant lasts for **this turn only**. The next user message resets it, so you
  will assess and ask again, by design.
- `askonce grant/reset/check` are auto-approved, so recording approvals never
  triggers a prompt.
- The danger list is user-configurable via `askonce setup`. If the user says an
  operation shouldn't be treated as dangerous, point them there.
- If the user has expressed a blanket preference (e.g. "just do it, don't ask"),
  you can lead with `askonce grant --approve-all` and a one-line summary rather
  than a full prompt, but still name any dangerous operations first.
