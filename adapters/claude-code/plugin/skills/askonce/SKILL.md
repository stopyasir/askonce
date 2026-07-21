---
name: askonce
description: Batch-permission mode. Use at the START of every task that will run shell commands, edit files, or call tools/MCP servers. Assess all operations up front, present ONE consolidated approval prompt (flagging dangerous items), then proceed without repeated yes/no prompts.
---

# askonce: assess, ask once, then act

**The goal:** the user wants to approve permissions ONCE, up front, then walk away
from their desk while the task runs. Permissions that surface one at a time as you
reach each step, even just two of them minutes apart, chain the user to their desk
and defeat the entire point. Your job is to front-load every approval to the very
start. A `PreToolUse` hook auto-approves whatever the user OKs, so you are not
re-prompted for approved operations this turn.

## The flow (do this before taking actions)

1. **Look ahead over the WHOLE task.** Think through the concrete operations the
   request will require from start to finish, not just the first step:
   - shell commands (with the actual command lines you expect to run),
   - file creates/edits (which paths, roughly),
   - tool / MCP calls (which tools).
   Include operations you will only need in later steps. If the task needs five
   commands spread across five minutes, all five belong in this one approval. Do
   NOT begin work and discover permissions as you go. Skip only genuinely
   read-only steps (Read, Grep, Glob, LS, search); those are auto-approved.

2. **Decide by count AND timing** (the goal is: approve at the very start, then
   walk away):
   - **Zero** (all read-only) → just proceed.
   - **Exactly one, and it is your very first action** (nothing happens before it)
     → skip the picker; Claude's normal prompt is already at the start, so a picker
     adds nothing.
   - **Otherwise** → you MUST present the up-front picker before doing any work.
     This includes two-or-more approvals **and** the case of a *single* approval
     that only comes up after earlier reading/exploring/steps, an approval that
     surfaces partway through defeats the point even if it is the only one. This is
     the case askonce exists for.

   **The picker (two or more), never plain text.** Use the `AskUserQuestion` tool so
   the user SELECTS an option (arrow keys / click), instead of typing a reply.
   The first question offers three options: **Approve all**, **Review one by one**,
   **Deny**. Put the plan in the question text, and name any dangerous operations
   with a ⚠️ and a one-line reason so nothing destructive is hidden. For example
   the question body might read:

   > I'll need to: create `index.html`, `style.css`, `script.js`; run `npm init -y`.
   > ⚠️ none are destructive. Approve all, review each, or deny?

   The wording above is just an example: phrase it to fit the task. What stays
   fixed is the **option set** (the buttons): `Approve all` / `Review one by one` /
   `Deny`. (Claude Code's picker also appends its own "type something" / chat
   escape options; that is expected and not something askonce controls.)

3. **Act on the selection:**
   - **Approve all** → run `askonce grant --approve-all`, then do the work with no
     further permission prompts.
   - **Review one by one** → call `AskUserQuestion` again with ONE question per
     operation (options **Approve** / **Deny**), batched into a single call so the
     user tabs through them. For each **Approve**, record it:
     - command: `askonce grant --bash "npm test"` (add `--prefix` to approve a
       command prefix, e.g. approve all `git ` subcommands)
     - file glob: `askonce grant --edit "src/**"`
     - tool: `askonce grant --tool mcp__github__create_issue`
     Anything not approved simply falls back to Claude Code's normal prompt.
   - **Deny** → do not grant anything; stop and replan with the user.

4. **Top-ups.** If a genuinely new, unforeseen need appears mid-task, do a short
   follow-up `AskUserQuestion` for just the new items. Do not silently expand scope.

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
