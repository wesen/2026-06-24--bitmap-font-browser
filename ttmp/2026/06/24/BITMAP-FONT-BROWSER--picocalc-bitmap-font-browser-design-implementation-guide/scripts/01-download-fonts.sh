#!/usr/bin/env bash
# 01-download-fonts.sh
# Download the ianhan/BitmapFonts collection into the project's assets/ folder.
#
# Strategy: shallow clone the upstream repo to a temp dir, then copy the
# `fonts/` tree (PNG sprite sheets, incl. the font-pack/ subfolder) into
# assets/fonts/. Shallow clone is faster and more reliable than fetching
# 800+ individual files through the GitHub contents API.
#
# Idempotent: re-running refreshes assets/fonts/ from a fresh clone.
set -euo pipefail

REPO_URL="https://github.com/ianhan/BitmapFonts.git"
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../../../.." && pwd)"
DEST="${PROJECT_ROOT}/assets/fonts"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "Project root: $PROJECT_ROOT"
echo "Destination : $DEST"
echo "Cloning $REPO_URL (depth 1) ..."
git clone --depth 1 --quiet "$REPO_URL" "$TMP/BitmapFonts"

mkdir -p "$DEST"
# Copy all PNG sheets, preserving the font-pack/ subdirectory structure.
cp -R "$TMP/BitmapFonts/fonts/." "$DEST/"

# Keep upstream provenance docs alongside the assets.
cp "$TMP/BitmapFonts/previews.md" "$DEST/UPSTREAM-previews.md" 2>/dev/null || true
cp "$TMP/BitmapFonts/README.md"   "$DEST/UPSTREAM-README.md"   2>/dev/null || true

ROOT_COUNT=$(find "$DEST" -maxdepth 1 -name '*.png' | wc -l | tr -d ' ')
PACK_COUNT=$(find "$DEST/font-pack" -name '*.png' 2>/dev/null | wc -l | tr -d ' ')
TOTAL=$(find "$DEST" -name '*.png' | wc -l | tr -d ' ')
echo "Done. root PNGs=$ROOT_COUNT font-pack PNGs=$PACK_COUNT total=$TOTAL"
