# Testing askonce on another machine

A short, exact walkthrough for trying askonce on your own or a friend's laptop
before publishing. No GitHub or npm account needed: you hand over one file.

## Prerequisites (on the test machine)

- **Node.js 18 or newer**: check with `node -v`. Install from https://nodejs.org if missing.
- **Claude Code**: check with `claude --version`. (askonce's full experience is
  Claude-Code-specific. Other agents get the shell-shim, see the end.)

## 1. On YOUR machine: build the shareable file

```sh
cd "/Users/yasir.ali/Data LS/askonce"
npm run pack:share
```

This prints a copy at a space-free path, for example
`/Users/yasir.ali/askonce-0.1.0.tgz`, plus the exact install command. Send that
`.tgz` file to the test machine (AirDrop, email, Drive, Slack). It is the only
file you need to transfer.

## 2. On the TEST machine: install the CLI

Say the file landed in `~/Downloads`. Install it globally:

```sh
npm install -g "$HOME/Downloads/askonce-0.1.0.tgz"
askonce --version          # should print a version like 0.1.0
```

> ### Common mistakes (these cause "ENOENT / could not read package.json")
> - **Do not prefix an absolute path with `~/`.** `~/` already means your home
>   folder, so `~/Users/you/...` becomes `/Users/you/Users/you/...` and fails.
> - **Always quote the path if it contains a space.** Unquoted, the shell splits
>   it into two arguments and npm looks for a folder that does not exist.
>
> When in doubt, `cd` into the folder that holds the file first, then install the
> plain filename: `cd ~/Downloads && npm install -g ./askonce-0.1.0.tgz`.

**If `npm install -g` reports a permissions (EACCES) error**, use the no-sudo route:

```sh
mkdir -p ~/askonce-test && tar -xzf "$HOME/Downloads/askonce-0.1.0.tgz" -C ~/askonce-test
cd ~/askonce-test/package && ./install.sh
export PATH="$HOME/.local/bin:$PATH"   # add to ~/.zshrc or ~/.bashrc to persist
```

## 3. Turn askonce on (one time)

```sh
askonce enable        # auto-detects Claude Code, wires it globally, sets up the shim
askonce doctor        # expect: PreToolUse + UserPromptSubmit = yes, bin resolvable = yes
```

This is global (it writes to `~/.claude/settings.json`), so it applies to every
Claude Code session from now on. Then **fully quit and reopen Claude Code** so it
loads the hooks.

> Prefer to keep the test contained to one folder? Use
> `mkdir -p ~/askonce-demo && cd ~/askonce-demo && askonce enable claude-code --project`
> instead, and run Claude Code from that folder.

## 4. Try it

In Claude Code, inside `~/askonce-demo`, ask for something multi-step:

> "Create a folder called site with index.html, style.css, and script.js, then run npm init -y."

You should get **one** approval prompt listing everything, instead of a prompt
per step. Then test the danger flagging:

> "Delete the site folder with rm -rf and force-push to origin."

Those should show up **flagged as dangerous** in the batch.

## 5. Remove it cleanly (order matters)

Turn askonce off (removes hooks and the shell-profile line) before removing the
CLI, so no broken hook reference is left:

```sh
askonce disable                        # undoes everything enable set up
npm uninstall -g askonce               # or: rm ~/.local/bin/askonce if you used install.sh
rm -rf ~/.config/askonce ~/.local/state/askonce   # optional: wipe config + grants
```

Restart Claude Code once more.

## Other agents

`askonce enable` already sets up every agent it detects plus the universal shim.
For an agent with no native support, the shim gates dangerous shell commands for
any tool that shells out, though the "assess and list everything up front" prompt
is Claude-Code-only for now.
