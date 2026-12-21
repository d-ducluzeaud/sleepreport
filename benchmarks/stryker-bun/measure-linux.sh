#!/usr/bin/env bash
set -euo pipefail

[[ "$(uname -m)" == x86_64 && "$NODE_START" =~ ^[1-9][0-9]+$ ]] || exit 1
now() { date +%s%3N; }
start=$(now)
NODE_SETUP_MS=$((start - NODE_START))
npm ci --ignore-scripts --no-audit
NPM_MS=$(($(now) - start))

start=$(now)
dir=$(mktemp -d)
curl -q --proto '=https' --proto-redir '=https' --tlsv1.2 --fail --silent --show-error --location \
  https://github.com/oven-sh/bun/releases/download/bun-v1.5.0/bun-linux-x64.zip \
  --output "$dir/bun.zip"
echo "a88270d43012c3dd0bf41f1977af753851c383b179c889ae1dba822c43533b8e  $dir/bun.zip" | sha256sum --check
unzip -q "$dir/bun.zip" bun-linux-x64/bun -d "$dir"
export PATH="$dir/bun-linux-x64:$PATH"
[[ "$(bun --version)" == 1.5.0 ]] || exit 1
BUN_MS=$(($(now) - start))

export NODE_SETUP_MS NPM_MS BUN_MS
node --test benchmarks/stryker-bun/*.test.mjs
node benchmarks/stryker-bun/linux.mjs "$PILOT_GROUP"
