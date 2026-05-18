#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CHROME_DIR="$REPO_ROOT/chrome"
DIST_DIR="$REPO_ROOT/dist"
VERSION=$(jq -r .version "$CHROME_DIR/manifest.json")
OUTFILE="$DIST_DIR/copilot-usage-viewer-chrome-v${VERSION}.zip"

# Check required icons exist in repo root
missing=()
for size in 16 48 128; do
  [[ -f "$REPO_ROOT/icon${size}.png" ]] || missing+=("icon${size}.png")
done
if [[ ${#missing[@]} -gt 0 ]]; then
  echo "Error: missing icon files in repo root: ${missing[*]}" >&2
  exit 1
fi

mkdir -p "$DIST_DIR"

# Copy chrome dir into a temp location, dereferencing all symlinks
TMPDIR=$(mktemp -d)
trap 'rm -rf "$TMPDIR"' EXIT
cp -rL "$CHROME_DIR/." "$TMPDIR/"

# Zip from inside the temp dir so the zip root contains the extension files directly
(cd "$TMPDIR" && zip -qr "$OUTFILE" .)

echo "Created: $OUTFILE"
