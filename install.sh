#!/bin/sh
# askonce install script (fallback for people who don't want npm).
#
#   ./install.sh              # install the CLI AND enable askonce globally (one-time setup)
#   ./install.sh --cli-only   # install just the `askonce` command, do not enable anything
#   ./install.sh claude-code  # install the CLI and enable a specific agent only
#
# It symlinks the CLI into ~/.local/bin (no sudo needed), then runs
# `askonce enable` so it works in every session with nothing more to do.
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

# 4. Complete the one-time setup by enabling askonce globally, unless the user
#    asked for the CLI only.
if [ "${1:-}" = "--cli-only" ]; then
  echo ""
  echo "Installed the CLI only. Enable it whenever you like with:  askonce enable"
else
  echo ""
  if [ "$#" -ge 1 ]; then
    node "$BIN_SRC" enable "$@"    # enable a specific agent
  else
    node "$BIN_SRC" enable         # auto-detect + enable everything, globally
  fi
fi

echo ""
echo "Tips:"
echo "  askonce doctor            # verify everything is wired"
echo "  askonce setup             # review/edit the danger list (interactive)"
echo "  askonce disable           # undo everything askonce set up"
