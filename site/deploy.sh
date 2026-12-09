#!/usr/bin/env bash
# Run ON the EC2 server (needs curl, jq, sudo) after publishing a GitHub release:
#   sudo bash deploy.sh
# Copies the landing page and the latest published release's installers into $WEB_ROOT.
# Drafts are not picked up: publish the release on GitHub first.
set -euo pipefail

REPO="${REPO:-harshitsharma7017/fiducial_electron}"
WEB_ROOT="${WEB_ROOT:-/var/www/quote-fetcher}"
HERE="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

release="$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest")"
version="$(jq -re .tag_name <<<"$release")"
published="$(jq -re .published_at <<<"$release")"
echo "Latest release: $version"

# Each installer is saved under a stable name; the page links to those names.
fetch() { # $1 = jq test on the asset name, $2 = stable file name
  local url
  url="$(jq -re --arg re "$1" '[.assets[] | select(.name | test($re))][0].browser_download_url' <<<"$release")"
  echo "  $2 <- $url"
  curl -fL --retry 3 -o "$TMP/$2" "$url"
}
fetch 'arm64\.dmg$'                 Fiducial-Quote-Fetcher-mac-arm64.dmg
fetch '^((?!arm64).)*\.dmg$'        Fiducial-Quote-Fetcher-mac-intel.dmg
fetch '\.exe$'                      Fiducial-Quote-Fetcher-windows.exe

install -d "$WEB_ROOT/downloads"
install -m 644 "$HERE/index.html" "$WEB_ROOT/index.html"
install -m 644 "$TMP"/Fiducial-Quote-Fetcher-* "$WEB_ROOT/downloads/"
jq -n --arg v "${version#v}" --arg p "$published" '{version:$v, published:$p}' >"$WEB_ROOT/downloads/latest.json"
chmod 644 "$WEB_ROOT/downloads/latest.json"
echo "Done: $WEB_ROOT now serves $version"
