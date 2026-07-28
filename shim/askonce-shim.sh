#!/bin/sh
# askonce universal command shim (Tier 3).
#
# Installed as a symlink named after a guarded command (rm, git, curl, ...).
# When the AI agent shells out to that command, this runs first: it asks askonce
# whether the command is dangerous, lets safe ones through untouched, and gates
# dangerous ones (with a one-key "approve all here" option).
#
# Placeholders @@NODE@@ / @@BIN@@ / @@SHIM_DIR@@ are filled in at install time.
NODE="@@NODE@@"
BIN="@@BIN@@"
SHIM_DIR="@@SHIM_DIR@@"
DISABLED_FLAG="@@DISABLED_FLAG@@"

name=$(basename "$0")

# Find the real binary, skipping our own shim dir so we don't recurse.
real=""
OLDIFS=$IFS
IFS=:
for d in $PATH; do
  [ "$d" = "$SHIM_DIR" ] && continue
  if [ -x "$d/$name" ] && [ "$d/$name" != "$0" ]; then
    real="$d/$name"
    break
  fi
done
IFS=$OLDIFS

if [ -z "$real" ]; then
  echo "askonce-shim: could not find the real '$name' on PATH" >&2
  exit 127
fi

# Global kill switch: if askonce is disabled, pass straight through (no Node,
# no gating). This is the instant escape hatch set by `askonce --disable`.
if [ -f "$DISABLED_FLAG" ]; then
  exec "$real" "$@"
fi

cmd="$name $*"

# No --key: check (and grant, below) default to the current directory, the SAME
# key `askonce grant --approve-all` uses. So a single "Approve all" covers this
# shell too, and there is no separate TTY-based key to get out of sync.
decision=$("$NODE" "$BIN" check --shim --kind bash --command "$cmd" --format plain 2>/dev/null)

if [ "$decision" = "allow" ]; then
  exec "$real" "$@"
fi

# decision == ask: a dangerous command not yet approved for this shell.
# Probe whether /dev/tty is actually usable (not just present) before prompting.
if { printf '' >/dev/tty; } 2>/dev/null; then
  printf 'askonce: run dangerous command "%s"? [y]es once / [a]ll here / [N]o: ' "$cmd" > /dev/tty
  ans=""
  read ans < /dev/tty 2>/dev/null || ans=""
  case "$ans" in
    y|Y|yes|YES) exec "$real" "$@" ;;
    a|A|all|ALL)
      "$NODE" "$BIN" grant --approve-all >/dev/null 2>&1
      exec "$real" "$@" ;;
    *) echo "askonce: blocked '$name'." >&2; exit 1 ;;
  esac
else
  echo "askonce: blocked dangerous '$name' (no TTY to confirm)." >&2
  echo "         pre-approve with: askonce grant --approve-all" >&2
  exit 1
fi
