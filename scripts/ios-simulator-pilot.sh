#!/usr/bin/env bash
set -euo pipefail

fail() {
  printf '%s\n' "$1" >&2
  exit "${2:-1}"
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

# Emit only validated fields, immediately. Never replay a job's summary or tool logs.
record() {
  printf 'Pilot: %s: %s\n' "$1" "$2"
  printf -- '- %s: `%s`\n' "$1" "$2" >> "$summary"
}

record_digest() {
  local digest digest_pattern='^[0-9a-f]{64}  -$'
  digest="$(shasum -a 256 2>/dev/null < "$2")" || fail "Could not compute $1." "$?"
  [[ $digest =~ $digest_pattern ]] || fail "Invalid $1."
  record "$1" "${digest%% *}"
}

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
  if ! rm -rf -- "$scratch" 2>/dev/null; then
    printf 'Could not remove the pilot scratch directory.\n' >&2
    status=1
  fi
  local outcome=failed
  if [[ $status -eq 0 ]]; then outcome=passed; fi
  local result="Result: $outcome ($((SECONDS - pilot_start)) s total)."
  printf '\n%s\n' "$result" >> "$summary"
  printf 'Pilot: %s\n' "$result"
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
    fail "$label failed. Reproduce in a disposable checkout for detailed diagnostics."
  fi
  printf 'Finished: %s (%s s, %s s total)\n' "$label" "$((SECONDS - started))" "$((SECONDS - pilot_start))"
  printf -- '- %s: %s s\n' "$label" "$((SECONDS - started))" >> "$summary"
}

printf '## iOS simulator pilot (advisory)\n\n' >> "$summary"
record 'Pull request' "${PILOT_PR_NUMBER:-main baseline}"
record 'Candidate' "$2"
record 'Base' "$PILOT_BASE_SHA"
record 'Workflow' "$GITHUB_SHA"
record 'Run ID' "$GITHUB_RUN_ID (attempt $GITHUB_RUN_ATTEMPT)"

image_os=${ImageOS:-unavailable}
image_version=${ImageVersion:-unavailable}
[[ $image_os =~ ^macos-?[0-9]+(-arm64|-x64)?$ ]] || image_os=unavailable
[[ $image_version =~ ^[0-9]{8}(\.[0-9]+){1,2}$ ]] || image_version=unavailable
record 'Runner image' "$image_os ($image_version)"

xcode_pattern='^Xcode [0-9]+(\.[0-9]+){1,2}
Build version [0-9]+[A-Z][0-9]+[a-z]?$'
xcode_version="$(xcodebuild -version 2>/dev/null)" || fail 'Could not read the Xcode version.' "$?"
[[ $xcode_version =~ $xcode_pattern ]] || xcode_version=unavailable
record 'Xcode' "${xcode_version/$'\n'/ }"
node_version="$(node --version 2>/dev/null)" || fail 'Could not read the Node version.' "$?"
[[ $node_version =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || node_version=unavailable
record 'Node' "$node_version"
cocoapods_version="$(pod --version 2>/dev/null)" || fail 'Could not read the CocoaPods version.' "$?"
[[ $cocoapods_version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || cocoapods_version=unavailable
record 'CocoaPods' "$cocoapods_version"

mkdir -p "$scratch/verifier/scripts" "$scratch/install"
cp "$script_dir/ios-simulator-smoke.sh" "$script_dir/ios-simulator-heading.swift" \
  "$scratch/verifier/scripts/"
git -C "$candidate" show "$2:app.json" 2>/dev/null > "$scratch/verifier/app.json" ||
  fail 'Could not read the candidate app configuration.' "$?"
bundle_id="$(node --input-type=commonjs -e '
  const { readFileSync } = require("node:fs");
  const config = JSON.parse(readFileSync(process.argv[1], "utf8"));
  const id = config.expo?.ios?.bundleIdentifier;
  if (typeof id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9.-]*$/.test(id)) process.exit(1);
  process.stdout.write(id);
' "$scratch/verifier/app.json" 2>/dev/null)" || fail 'Could not read the candidate iOS bundle identifier.'
record 'Candidate bundle identifier' "$bundle_id"
run_stage 'Reject an unrelated bundle before Xcode' \
  node --test "$script_dir/ios-simulator-smoke.test.ts"

selection="$(xcrun simctl list runtimes --json 2>/dev/null | jq -er 2>/dev/null '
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
record 'Simulator' "$device (iOS $runtime_version)"
created="$(xcrun simctl create "SleepReport-Pilot-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT" "$device" "$runtime" 2>/dev/null)" ||
  fail 'Simulator creation failed.' "$?"
[[ $created =~ $uuid_pattern ]] || fail 'Simulator creation did not return a UUID.'
simulator=$created
xcrun simctl boot "$simulator" >/dev/null 2>&1 || fail 'Simulator boot failed.' "$?"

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
  record_digest 'Generated Podfile.lock SHA-256' ios/Podfile.lock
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
record_digest 'Install input archive SHA-256' "$archive"
run_stage 'Extract the archived app for installation' ditto -x -k "$archive" "$scratch/install"
verifier="$scratch/verifier/scripts"
run_stage 'Compile the Vision heading check' xcrun swiftc -module-cache-path "$scratch/module-cache" \
  "$verifier/ios-simulator-heading.swift" -o "$verifier/check-heading"
smoke=(bash "$verifier/ios-simulator-smoke.sh" "$simulator" "$scratch/install/SleepReport.app")
run_stage 'Install, launch, and check the title and PID' "${smoke[@]}" --pilot

verify_controlled_exit() {
  local marker="$verifier/controlled-exit" status=0
  [[ ! -e $marker && ! -L $marker ]] || return 1
  "${smoke[@]}" --controlled-exit || status=$?
  # Neither a tool exit code nor text in a tool log can establish process loss.
  [[ $status -eq 42 && -f $marker && ! -L $marker ]] &&
    cmp -s "$marker" - <<< 'launched process exited'
}
run_stage 'Verify controlled exit after heading recognition' verify_controlled_exit
