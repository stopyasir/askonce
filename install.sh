#!/bin/sh
# askonce installer.
#
#   ./install.sh              # install the CLI AND enable it for Claude Code (recommended)
#   ./install.sh --all        # also set up every other agent detected + the universal shim
#   ./install.sh --cli-only   # install just the `askonce` command, enable nothing
#   ./install.sh <agent>      # install the CLI and enable one agent (e.g. codex, gemini)
#
# It symlinks the CLI into ~/.local/bin (no sudo needed), then wires askonce
# into Claude Code globally so it works in every session with nothing more to do.
# The default does NOT touch your shell profile; use --all for the shim.
set -eu

REPO="$(cd "$(dirname "$0")" && pwd)"
BIN_SRC="$REPO/bin/askonce.js"

# 0. Sanity: are we actually inside an askonce checkout/package?
if [ ! -f "$BIN_SRC" ]; then
  echo "askonce: cannot find bin/askonce.js next to this script." >&2
  echo "         Run install.sh from inside the askonce folder (a git clone or an" >&2
  echo "         extracted release tarball), not a copy of the script alone." >&2
  exit 1
fi

# 1. Require Node 18+.
if ! command -v node >/dev/null 2>&1; then
  echo "askonce: Node.js is required but not found." >&2
  echo "         Install Node 18+ from https://nodejs.org and re-run." >&2
  exit 1
fi
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "askonce: Node 18+ required (found $(node -v 2>/dev/null || echo unknown))." >&2
  echo "         Install a newer Node from https://nodejs.org and re-run." >&2
  exit 1
fi

# 2. Make the CLI executable and link it onto PATH.
chmod +x "$BIN_SRC" 2>/dev/null || true
BIN_DIR="${ASKONCE_BIN_DIR:-$HOME/.local/bin}"
mkdir -p "$BIN_DIR"
ln -sf "$BIN_SRC" "$BIN_DIR/askonce"
echo "askonce: linked $BIN_DIR/askonce -> $BIN_SRC"

# 3. PATH hint.
case ":$PATH:" in
  *":$BIN_DIR:"*) : ;;
  *)
    echo ""
    echo "  NOTE: $BIN_DIR is not on your PATH. Add this to ~/.zshrc or ~/.bashrc:"
    echo "      export PATH=\"$BIN_DIR:\$PATH\""
    echo "  then restart your shell."
    ;;
esac

# 4. Complete the one-time setup.
echo ""
case "${1:-}" in
  --cli-only)
    echo "Installed the CLI only. Enable it with:  askonce enable claude-code"
    ;;
  --all)
    node "$BIN_SRC" enable                  # every detected native agent (claude/codex/gemini/opencode)
    node "$BIN_SRC" enable shell-shim        # opt-in universal shim (this one edits your shell PATH)
    ;;
  "")
    node "$BIN_SRC" enable claude-code      # default: wire Claude Code globally, nothing else
    ;;
  *)
    node "$BIN_SRC" enable "$@"             # a specific agent, e.g. ./install.sh codex
    ;;
esac

echo ""
echo "Next: restart Claude Code, then just use it. Tips:"
echo "  askonce doctor            # verify it is wired"
echo "  askonce setup             # review/edit the danger list (interactive)"
echo "  askonce disable           # undo everything askonce set up"
