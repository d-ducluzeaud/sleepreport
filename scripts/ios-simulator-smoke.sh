#!/usr/bin/env bash
set -euo pipefail

mode=
if [[ $# -eq 3 && ( $3 == --pilot || $3 == --controlled-exit ) ]]; then
  mode=$3
  set -- "$1" "$2"
fi
if [[ $# -ne 2 || ! $1 =~ ^[[:xdigit:]]{8}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{12}$ ]]; then
  printf 'Usage: %s <booted-simulator-UUID> <path-to-SleepReport.app> [--pilot|--controlled-exit]\n' "$0" >&2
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
  if (typeof identifier !== "string" || !/^[A-Za-z0-9][A-Za-z0-9.-]*$/.test(identifier)) process.exit(1);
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
trap 'rm -rf "$work" || exit 1' EXIT

# The pilot copies this script and builds Vision once in its private directory.
checker="$script_dir/check-heading"
if [[ -z $mode ]]; then
  checker="$work/check-heading"
  xcrun swiftc -module-cache-path "$work/module-cache" \
    "$script_dir/ios-simulator-heading.swift" -o "$checker"
fi
xcrun simctl install "$simulator" "$app"
launch="$(xcrun simctl launch --terminate-running-process "$simulator" "$bundle_id")"
printf '%s\n' "$launch"
pid="${launch##*: }"
if [[ ! $pid =~ ^[1-9][0-9]*$ || $launch != "$bundle_id: $pid" ]]; then
  printf 'Could not identify the launched app process.\n' >&2
  exit 2
fi

# A missing PID means nothing if the listing failed, was empty, or was malformed.
# A replacement app or a PID belonging to another job is also inconclusive.
read_process_state() {
  if ! state="$(xcrun simctl spawn "$simulator" launchctl list |
    awk -v pid="$pid" -v label="UIKitApplication:$bundle_id[" '
      NR == 1 {
        if (NF != 3 || $1 != "PID" || $2 != "Status" || $3 != "Label") invalid = 1
        next
      }
      NF != 3 || $1 !~ /^(-|[1-9][0-9]*)$/ || $2 !~ /^-?[0-9]+$/ { invalid = 1; next }
      $1 != "-" {
        live = 1
        app = index($3, label) == 1
        if (app && substr($3, length(label) + 1) !~ /^[^]]+\]/) invalid = 1
        if ($1 == pid && app) found = 1
        else if ($1 == pid || app) invalid = 1
      }
      END {
        if (invalid || !live) exit 1
        print found ? "running" : "missing"
      }
    ')"; then
    printf 'Could not verify simulator process data.\n' >&2
    exit 2
  fi
}

for ((attempt = 1; attempt <= 15; attempt++)); do
  screenshot="$work/home-$attempt.png"
  xcrun simctl io "$simulator" screenshot "$screenshot" >/dev/null 2>&1 || {
    printf 'Could not capture the simulator display.\n' >&2
    exit 2
  }
  if "$checker" "$screenshot"; then
    break
  else
    status=$?
    [[ $status -eq 1 ]] || exit 2
  fi
  if [[ $attempt -eq 15 ]]; then
    printf 'iOS simulator smoke failed: SleepReport heading never appeared.\n' >&2
    exit 1
  fi
  sleep 1
done

if [[ $mode == --controlled-exit ]]; then
  read_process_state
  [[ $state == running ]] || exit 2
  xcrun simctl terminate "$simulator" "$bundle_id" || exit 2
fi

read_process_state
# launchctl can briefly retain the terminated job. Only retry a valid live reading.
if [[ $mode == --controlled-exit ]]; then
  for ((retry = 0; retry < 10; retry++)); do
    [[ $state == running ]] || break
    sleep 0.1
    read_process_state
  done
fi
if [[ $state == missing ]]; then
  printf 'The app process exited before the smoke check completed.\n' >&2
  if [[ $mode == --controlled-exit ]]; then
    (set -C; printf 'launched process exited\n' > "$script_dir/controlled-exit")
    exit 42
  fi
  exit 1
fi
[[ $state == running && $mode != --controlled-exit ]] || exit 2
printf 'iOS simulator smoke passed: SleepReport heading is visible.\n'
