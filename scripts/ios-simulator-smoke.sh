#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 2 || ! $1 =~ ^[[:xdigit:]]{8}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{12}$ ]]; then
  printf 'Usage: %s <booted-simulator-UUID> <path-to-SleepReport.app>\n' "$0" >&2
  exit 2
fi

if [[ $2 != *.app || ! -f "$2/Info.plist" ]]; then
  printf 'Expected a built simulator .app bundle with Info.plist.\n' >&2
  exit 2
fi

simulator="$1"
app="$(cd -- "$2" && pwd -P)"
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
if ! expected_bundle_id="$(node --input-type=commonjs -e '
  const { readFileSync } = require("node:fs");
  const config = JSON.parse(readFileSync(process.argv[1], "utf8"));
  const identifier = config.expo?.ios?.bundleIdentifier;
  if (typeof identifier !== "string" || identifier.length === 0) process.exit(1);
  process.stdout.write(identifier);
' "$script_dir/../app.json")"; then
  printf 'Could not read the configured SleepReport identifier from app.json.\n' >&2
  exit 2
fi

bundle_id="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")"
if [[ "$bundle_id" != "$expected_bundle_id" ]]; then
  printf 'Bundle identifier %s does not match the configured SleepReport identifier %s.\n' \
    "$bundle_id" "$expected_bundle_id" >&2
  exit 2
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

xcrun swiftc -module-cache-path "$work/module-cache" \
  "$script_dir/ios-simulator-heading.swift" -o "$work/check-heading"
xcrun simctl install "$simulator" "$app"
launch="$(xcrun simctl launch --terminate-running-process "$simulator" "$bundle_id")"
printf '%s\n' "$launch"
pid="${launch##*: }"
if [[ ! $pid =~ ^[1-9][0-9]*$ ]]; then
  printf 'Could not identify the launched app process.\n' >&2
  exit 2
fi

for ((attempt = 1; attempt <= 15; attempt++)); do
  xcrun simctl io "$simulator" screenshot "$work/home.png" >/dev/null 2>&1 || {
    printf 'Could not capture the simulator display.\n' >&2
    exit 2
  }
  if "$work/check-heading" "$work/home.png"; then
    if ! xcrun simctl spawn "$simulator" launchctl list |
      awk -v pid="$pid" -v label="UIKitApplication:$bundle_id[" '
        $1 == pid && index($3, label) == 1 { found = 1 }
        END { exit !found }
      '; then
      printf 'The app process exited before the smoke check completed.\n' >&2
      exit 1
    fi
    printf 'iOS simulator smoke passed: SleepReport heading is visible.\n'
    exit 0
  else
    status=$?
    [[ $status -eq 1 ]] || exit "$status"
  fi
  if [[ $attempt -lt 15 ]]; then
    sleep 1
  fi
done

printf 'iOS simulator smoke failed: SleepReport heading never appeared.\n' >&2
exit 1
