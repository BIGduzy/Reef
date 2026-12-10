#!/bin/sh
# Installs the reef command on Linux and WSL from a GitHub release of Reef.
#
#   curl -fsSL https://github.com/BIGduzy/Reef/releases/latest/download/install.sh | sh
#
# REEF_VERSION picks a release such as v0.1.0 instead of the latest one, and REEF_INSTALL_DIR the
# folder reef goes in instead of ~/.local/bin. REEF_DOWNLOAD_URL replaces the address of the
# release files, for a mirror.
set -eu

repo="BIGduzy/Reef"
install_dir="${REEF_INSTALL_DIR:-$HOME/.local/bin}"

fail() {
  echo "$1" >&2
  exit 1
}

case "$(uname -s)" in
  Linux) os="linux" ;;
  *) fail "Reef has no build for $(uname -s) yet." ;;
esac
case "$(uname -m)" in
  x86_64 | amd64) arch="x64" ;;
  aarch64 | arm64) arch="arm64" ;;
  *) fail "Reef has no build for $(uname -m) processors yet." ;;
esac
asset="reef-$os-$arch"

if [ -n "${REEF_DOWNLOAD_URL:-}" ]; then
  base="$REEF_DOWNLOAD_URL"
elif [ -n "${REEF_VERSION:-}" ]; then
  base="https://github.com/$repo/releases/download/$REEF_VERSION"
else
  base="https://github.com/$repo/releases/latest/download"
fi

download() {
  if command -v curl > /dev/null 2>&1; then
    curl -fsSL "$1" -o "$2"
  elif command -v wget > /dev/null 2>&1; then
    wget -q "$1" -O "$2"
  else
    fail "Installing Reef needs curl or wget."
  fi
}

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

echo "Downloading $asset"
download "$base/$asset" "$tmp/reef" || fail "Couldn't download $base/$asset"
download "$base/checksums.txt" "$tmp/checksums.txt" ||
  fail "Couldn't download $base/checksums.txt"

expected="$(awk -v name="$asset" '$2 == name || $2 == "*" name { print $1 }' "$tmp/checksums.txt")"
actual="$(sha256sum "$tmp/reef" | cut -d ' ' -f 1)"
[ -n "$expected" ] || fail "checksums.txt has no checksum for $asset."
[ "$expected" = "$actual" ] || fail "The download of $asset is damaged, its checksum doesn't match."

mkdir -p "$install_dir"
install -m 755 "$tmp/reef" "$install_dir/reef"
echo "Installed reef in $install_dir"

case ":$PATH:" in
  *":$install_dir:"*) echo "Run reef in a folder with Mermaid diagrams to open them." ;;
  *)
    echo "$install_dir isn't on your PATH yet. Add this line to your ~/.bashrc or ~/.zshrc."
    echo "  export PATH=\"$install_dir:\$PATH\""
    ;;
esac
