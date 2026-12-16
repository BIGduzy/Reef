#!/bin/sh
# Installs the reef command on Linux and WSL from the release zip this script came in. It installs
# the reef program next to this script and downloads nothing.
#
#   sh install.sh
#
# REEF_INSTALL_DIR picks the folder reef goes in instead of ~/.local/bin.
set -eu

here="$(cd "$(dirname "$0")" && pwd)"
program="$here/reef"
install_dir="${REEF_INSTALL_DIR:-$HOME/.local/bin}"

fail() {
  echo "$1" >&2
  exit 1
}

[ -f "$program" ] || fail "There is no reef program next to this script. Unzip the whole release first."
chmod 755 "$program"
case "$(uname -m)" in
  x86_64 | amd64) arch="x64" ;;
  aarch64 | arm64) arch="arm64" ;;
  *) arch="$(uname -m)" ;;
esac
# A program built for another processor doesn't start, so this checks the zip fits this computer.
version="$("$program" --version 2> /dev/null)" ||
  fail "This reef doesn't run on this computer. Download the zip for linux-$arch instead."

mkdir -p "$install_dir"
install -m 755 "$program" "$install_dir/reef"
echo "Installed reef $version in $install_dir"

case ":$PATH:" in
  *":$install_dir:"*) echo "Run reef in a folder with Mermaid diagrams to open them." ;;
  *)
    echo "$install_dir isn't on your PATH yet. Add this line to your ~/.bashrc or ~/.zshrc."
    echo "  export PATH=\"$install_dir:\$PATH\""
    ;;
esac
