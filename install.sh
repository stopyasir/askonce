#!/bin/sh
# askonce install script (fallback for people who don't want npm).
#
# Run from a clone:   ./install.sh            # just install the `askonce` CLI
#                     ./install.sh claude-code # ...and wire up an agent
#
# It symlinks the CLI into ~/.local/bin (no sudo needed) and, optionally, runs
# `askonce install <agent>`.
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

# 4. Optional: wire up an agent passed as the first argument.
if [ "$#" -ge 1 ]; then
  echo ""
  node "$BIN_SRC" install "$@"
fi

echo ""
echo "Done. Next:"
echo "  askonce setup             # review/edit the danger list (interactive)"
echo "  askonce install claude-code   # wire up Claude Code (or: shell-shim, opencode, ...)"
echo "  askonce doctor            # verify everything"
