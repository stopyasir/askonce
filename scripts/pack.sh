#!/bin/sh
# Build a shareable tarball and drop a copy at a SPACE-FREE path in $HOME, then
# print the exact, copy-pasteable install command. This avoids the classic
# "unquoted space in the path" and "doubled ~/" mistakes when installing.
set -eu

REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"

TGZ="$(npm pack 2>/dev/null | tail -1)"
DEST="$HOME/$TGZ"
cp -f "$REPO/$TGZ" "$DEST"

echo "Built: $REPO/$TGZ"
echo "Copy at a space-free path: $DEST"
echo ""
echo "Install it (works on your machine or a friend's) with:"
echo "  npm install -g \"$DEST\""
echo ""
echo "If npm -g needs sudo on their machine, use the no-sudo route instead:"
echo "  mkdir -p ~/askonce-test && tar -xzf \"$DEST\" -C ~/askonce-test"
echo "  cd ~/askonce-test/package && ./install.sh"
