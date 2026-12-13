#!/usr/bin/env bash
set -euo pipefail

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

sha_pattern='^([0-9a-f]{40}|[0-9a-f]{64})$'
uuid_pattern='^[[:xdigit:]]{8}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{12}$'
[[ $# -eq 2 && $2 =~ $sha_pattern ]] || fail 'Expected a disposable candidate checkout and its full SHA.'
[[ ${PILOT_BASE_SHA:-} =~ $sha_pattern && ${GITHUB_SHA:-} =~ $sha_pattern ]] ||
  fail 'Expected full base and workflow SHAs.'
[[ ${GITHUB_RUN_ID:-} =~ ^[1-9][0-9]*$ && ${GITHUB_RUN_ATTEMPT:-} =~ ^[1-9][0-9]*$ ]] ||
  fail 'Expected a GitHub Actions run ID and attempt number.'
[[ -z ${PILOT_PR_NUMBER:-} || $PILOT_PR_NUMBER =~ ^[1-9][0-9]*$ ]] ||
  fail 'Expected a numeric pull request number.'
summary="${GITHUB_STEP_SUMMARY:?Expected a GitHub Actions step summary path.}"
candidate="$(cd -- "$1" && pwd -P)"
checkout_root="$(git -C "$candidate" rev-parse --show-toplevel)"
checkout_head="$(git -C "$candidate" rev-parse HEAD)"
checkout_status="$(git -C "$candidate" status --porcelain --untracked-files=all --ignored)"
if [[ $checkout_root != "$candidate" || $checkout_head != "$2" || -n $checkout_status ]]; then
  fail 'Expected a clean checkout of the exact candidate SHA.'
fi
[[ ! -e "$candidate/ios" && ! -L "$candidate/ios" ]] ||
  fail 'This pilot expects to generate iOS from the Expo template.'

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
scratch="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/sleepreport-pilot.XXXXXX")"
simulator=
pilot_start=$SECONDS

finish() {
  local status=$?
  trap - EXIT
  if [[ -n $simulator ]]; then
    xcrun simctl shutdown "$simulator" >/dev/null 2>&1 || true
    if ! xcrun simctl delete "$simulator" >/dev/null 2>&1; then
      printf 'Could not delete the dedicated pilot simulator.\n' >&2
      status=1
    fi
  fi
  rm -rf -- "$scratch"
  if [[ $status -eq 0 ]]; then
    printf '\nResult: passed (%s s total).\n' "$((SECONDS - pilot_start))" >> "$summary"
  else
    printf '\nResult: failed (%s s total). See the failed stage in the job log.\n' \
      "$((SECONDS - pilot_start))" >> "$summary"
  fi
  exit "$status"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Keep command output on the private stage log (stderr). Only counters reach stdout.
run_command() {
  if [[ $1 != xcodebuild ]]; then
    "$@" >&2
    return
  fi
  # The foreground pipeline shares the build lifetime. pipefail preserves Xcode failures.
  "$@" 2>&1 | node --input-type=commonjs -e '
    const lines = require("node:readline").createInterface({ input: process.stdin });
    const start = performance.now();
    let compile = 0, link = 0, script = 0;
    function report() {
      const elapsed = Math.floor((performance.now() - start) / 1000);
      console.log(`Xcode progress (${elapsed} s): compile=${compile} link=${link} script=${script}`);
    }
    const timer = setInterval(report, 60000);
    lines.on("line", line => {
      if (/^(CompileC|SwiftCompile|CompileSwift) /.test(line)) compile++;
      else if (line.startsWith("Ld ")) link++;
      else if (line.startsWith("PhaseScriptExecution ")) script++;
    });
    lines.on("close", () => {
      clearInterval(timer);
      report();
    });
    process.stdin.pipe(process.stderr);
  '
}

run_stage() {
  local label="$1" started=$SECONDS
  shift
  printf 'Starting: %s (%s s total)\n' "$label" "$((started - pilot_start))"
  if ! run_command "$@" 2> "$scratch/stage.log"; then
    printf 'Failed: %s (%s s, %s s total)\n' "$label" "$((SECONDS - started))" "$((SECONDS - pilot_start))"
    printf '\nFailed: %s (%s s)\n' "$label" "$((SECONDS - started))" >> "$summary"
    if [[ ${GITHUB_ACTIONS:-false} != true ]]; then
      tail -n 30 "$scratch/stage.log" >&2
    fi
    fail "$label failed. Reproduce in a disposable checkout for detailed diagnostics."
  fi
  printf 'Finished: %s (%s s, %s s total)\n' "$label" "$((SECONDS - started))" "$((SECONDS - pilot_start))"
  printf -- '- %s: %s s\n' "$label" "$((SECONDS - started))" >> "$summary"
}

xcode_version="$(xcodebuild -version | paste -sd ' ' -)"
node_version="$(node --version)"
cocoapods_version="$(pod --version)"
{
  printf '## iOS simulator pilot (advisory)\n\n'
  printf -- '- Pull request: %s\n- Candidate: `%s`\n- Base: `%s`\n- Workflow: `%s`\n' \
    "${PILOT_PR_NUMBER:-main baseline}" "$2" "$PILOT_BASE_SHA" "$GITHUB_SHA"
  printf -- '- Run ID: %s (attempt %s)\n' "$GITHUB_RUN_ID" "$GITHUB_RUN_ATTEMPT"
  printf -- '- Runner image: %s (%s)\n' "${ImageOS:-local}" "${ImageVersion:-unavailable}"
  printf -- '- Xcode: %s\n' "$xcode_version"
  printf -- '- Node: %s\n- CocoaPods: %s\n' "$node_version" "$cocoapods_version"
} >> "$summary"

mkdir -p "$scratch/verifier/scripts" "$scratch/install"
cp "$script_dir/ios-simulator-smoke.sh" "$script_dir/ios-simulator-heading.swift" \
  "$scratch/verifier/scripts/"
git -C "$candidate" show "$2:app.json" > "$scratch/verifier/app.json"
bundle_id="$(node --input-type=commonjs -e '
  const { readFileSync } = require("node:fs");
  const config = JSON.parse(readFileSync(process.argv[1], "utf8"));
  const id = config.expo?.ios?.bundleIdentifier;
  if (typeof id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9.-]*$/.test(id)) process.exit(1);
  process.stdout.write(id);
' "$scratch/verifier/app.json")" || fail 'Could not read the candidate iOS bundle identifier.'
printf -- '- Candidate bundle identifier: `%s`\n' "$bundle_id" >> "$summary"
run_stage 'Reject an unrelated bundle before Xcode' \
  node --test "$script_dir/ios-simulator-smoke.test.ts"

selection="$(xcrun simctl list runtimes --json | jq -er '
  [ .runtimes[]
    | select(.isAvailable and (.identifier | startswith("com.apple.CoreSimulator.SimRuntime.iOS-")))
    | . + {iphone: ([.supportedDeviceTypes[]? | select(.productFamily == "iPhone")][0])}
    | select(.iphone != null and (.version | test("^[0-9]+(\\.[0-9]+)+$")))
  ]
  | max_by(.version | split(".") | map(tonumber))
  | select(. != null)
  | [.identifier, .iphone.identifier, .version] | @tsv
')" || fail 'No installed, available iOS runtime advertises a compatible iPhone.'
IFS=$'\t' read -r runtime device runtime_version <<< "$selection"
[[ $runtime =~ ^com\.apple\.CoreSimulator\.SimRuntime\.iOS-[0-9-]+$ &&
  $device =~ ^com\.apple\.CoreSimulator\.SimDeviceType\.iPhone-[A-Za-z0-9-]+$ &&
  $runtime_version =~ ^[0-9]+(\.[0-9]+)+$ ]] || fail 'Unexpected simulator identifiers.'
created="$(xcrun simctl create "SleepReport-Pilot-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT" "$device" "$runtime")"
[[ $created =~ $uuid_pattern ]] || fail 'Simulator creation did not return a UUID.'
simulator=$created
printf -- '- Simulator: `%s` (iOS %s)\n' "$device" "$runtime_version" >> "$summary"
xcrun simctl boot "$simulator"

(
  cd -- "$candidate"
  unset GH_TOKEN GITHUB_TOKEN ACTIONS_RUNTIME_TOKEN ACTIONS_ID_TOKEN_REQUEST_TOKEN ACTIONS_ID_TOKEN_REQUEST_URL
  unset GITHUB_ENV GITHUB_PATH GITHUB_OUTPUT GITHUB_STATE GITHUB_STEP_SUMMARY
  export CI=1 EXPO_NO_TELEMETRY=1 COCOAPODS_DISABLE_STATS=true
  export npm_config_cache="$scratch/npm-cache" npm_config_userconfig=/dev/null
  export CP_HOME_DIR="$scratch/cocoapods"
  run_stage 'Install JavaScript dependencies' npm ci --ignore-scripts --no-audit --no-fund
  run_stage 'Generate native project' ./node_modules/.bin/expo prebuild --platform ios \
    --no-install --template ./node_modules/expo/template.tgz
  run_stage 'Install CocoaPods dependencies' pod install --project-directory=ios
  lock_digest="$(shasum -a 256 ios/Podfile.lock)"
  printf -- '- Generated Podfile.lock SHA-256: `%s`\n' "${lock_digest%% *}" >> "$summary"
  run_stage 'Wait for dedicated simulator' xcrun simctl bootstatus "$simulator" -b
  run_stage 'Build simulator Release' xcodebuild -workspace ios/SleepReport.xcworkspace \
    -scheme SleepReport -configuration Release -destination "id=$simulator" \
    -derivedDataPath "$scratch/derived" CODE_SIGNING_ALLOWED=NO \
    ONLY_ACTIVE_ARCH=YES DEBUG_INFORMATION_FORMAT=dwarf build
)

app="$scratch/derived/Build/Products/Release-iphonesimulator/SleepReport.app"
[[ -d "$app" && ! -L "$app" && -s "$app/main.jsbundle" && ! -L "$app/main.jsbundle" ]] ||
  fail 'Expected a self-contained Release simulator app.'
archive="$scratch/SleepReport.app.zip"
run_stage 'Archive the simulator app' ditto -c -k --keepParent "$app" "$archive"
digest="$(shasum -a 256 "$archive")"
printf -- '- Install input archive SHA-256: `%s`\n' "${digest%% *}" >> "$summary"
run_stage 'Extract the archived app for installation' ditto -x -k "$archive" "$scratch/install"
run_stage 'Install, launch, and check the title and PID' \
  bash "$scratch/verifier/scripts/ios-simulator-smoke.sh" "$simulator" "$scratch/install/SleepReport.app"
