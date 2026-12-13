import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";

const sha = "a".repeat(40);
const simulator = "00000000-0000-0000-0000-000000000001";

function runPilot(t: TestContext, failure?: "build" | "smoke") {
  const work = realpathSync(mkdtempSync(join(tmpdir(), "sleepreport-pilot-test-")));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const candidate = join(work, "candidate");
  mkdirSync(candidate);
  const script = join(work, "ios-simulator-pilot.sh");
  copyFileSync(new URL("../../scripts/ios-simulator-pilot.sh", import.meta.url), script);
  writeFileSync(join(work, "ios-simulator-heading.swift"), "");
  writeFileSync(
    join(work, "ios-simulator-smoke.sh"),
    `echo "smoke $*" >> "$WORK/calls"
     echo sensitive-output
     echo sensitive-output >&2
     exit "$SMOKE_STATUS"`,
  );

  function tool(name: string, body: string) {
    writeFileSync(join(work, name), `#!/bin/sh\nset -eu\n${body}\n`, { mode: 0o755 });
  }

  tool(
    "git",
    `case "$3 $4" in
    "rev-parse --show-toplevel") echo "$2" ;;
    "rev-parse HEAD") echo "$GITHUB_SHA" ;;
    "show $GITHUB_SHA:app.json") echo '{"expo":{"ios":{"bundleIdentifier":"test.example"}}}' ;;
    "status --porcelain") ;;
    *) exit 1 ;;
  esac`,
  );
  tool("node", '[ "$1" = --test ] || exec "$NODE" "$@"');
  tool(
    "jq",
    `cat >/dev/null
    printf 'com.apple.CoreSimulator.SimRuntime.iOS-18-6\\tcom.apple.CoreSimulator.SimDeviceType.iPhone-16\\t18.6\\n'`,
  );
  tool(
    "xcrun",
    `echo "$*" >> "$WORK/calls"
    if [ "$2" = create ]; then echo "${simulator}"; fi`,
  );
  tool(
    "npm",
    `mkdir -p node_modules/.bin
    printf '#!/bin/sh\\nmkdir ios\\n' > node_modules/.bin/expo
    chmod +x node_modules/.bin/expo`,
  );
  tool("pod", 'if [ "$1" = --version ]; then echo 1; else touch ios/Podfile.lock; fi');
  tool("ditto", 'if [ "$1" = -c ]; then touch "$5"; fi');
  tool(
    "xcodebuild",
    `if [ "$1" = -version ]; then echo Xcode; exit 0; fi
    echo "$*" >> "$WORK/calls"
    while [ "$1" != -derivedDataPath ]; do shift; done
    app="$2/Build/Products/Release-iphonesimulator/SleepReport.app"
    mkdir -p "$app"
    echo bundle > "$app/main.jsbundle"
    echo 'CompileC /private/path'
    echo 'SwiftCompile /private/path'
    echo 'CompileSwift /private/path'
    echo '    CompileC /private/path'
    echo 'Ld /private/path' >&2
    echo '::warning::sensitive-output'
    if [ "$BUILD_STATUS" = 0 ]; then
      for n in $(seq 1 50); do [ ! -e "$WORK/tick" ] || break; sleep 0.02; done
    fi
    echo 'PhaseScriptExecution /private/path'
    exit "$BUILD_STATUS"`,
  );

  // Speed up the real heartbeat and hold Xcode open until it has fired.
  writeFileSync(
    join(work, "clock.cjs"),
    `
    const interval = setInterval;
    global.setInterval = (fn, ms) => {
      if (ms !== 60000) throw Error("Unexpected heartbeat interval");
      return interval(fn, 20);
    };
    const log = console.log;
    console.log = line => {
      log(line);
      if (line.endsWith("compile=3 link=1 script=0")) {
        require("node:fs").writeFileSync(process.env.WORK + "/tick", "");
      }
    };
  `,
  );
  const summaryPath = join(work, "summary");
  const result = spawnSync("/bin/bash", [script, candidate, sha], {
    encoding: "utf8",
    timeout: 15000,
    env: {
      PATH: [work, process.env.PATH].join(delimiter),
      NODE: process.execPath,
      NODE_OPTIONS: `--require="${join(work, "clock.cjs")}"`,
      WORK: work,
      RUNNER_TEMP: work,
      BUILD_STATUS: failure === "build" ? "65" : "0",
      SMOKE_STATUS: failure === "smoke" ? "1" : "0",
      PILOT_BASE_SHA: sha,
      GITHUB_SHA: sha,
      GITHUB_ACTIONS: "true",
      GITHUB_RUN_ID: "1",
      GITHUB_RUN_ATTEMPT: "1",
      GITHUB_STEP_SUMMARY: summaryPath,
    },
  });
  assert.equal(result.error, undefined);
  const calls = readFileSync(join(work, "calls"), "utf8");
  const summary = readFileSync(summaryPath, "utf8");
  assert.doesNotMatch(result.stdout + result.stderr + summary, /sensitive-output|\/private\/path/);
  assert.match(calls, new RegExp(`simctl shutdown ${simulator}\\nsimctl delete ${simulator}\\n$`));
  assert.deepEqual(
    readdirSync(work).filter((name) => name.startsWith("sleepreport-pilot.")),
    [],
  );
  return { ...result, calls, summary };
}

test("reports live stage times and safe Xcode counters while building a single-architecture Release", (t) => {
  const result = runPilot(t);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.calls, new RegExp(`-configuration Release -destination id=${simulator} `));
  assert.match(
    result.calls,
    /CODE_SIGNING_ALLOWED=NO ONLY_ACTIVE_ARCH=YES DEBUG_INFORMATION_FORMAT=dwarf build/,
  );
  assert.match(result.stdout, /Starting: Build simulator Release \(\d+ s total\)/);
  assert.match(result.stdout, /Xcode progress \(\d+ s\): compile=3 link=1 script=0/);
  assert.match(result.stdout, /Xcode progress \(\d+ s\): compile=3 link=1 script=1/);
  assert.match(result.stdout, /Finished: Build simulator Release \(\d+ s, \d+ s total\)/);
  assert.match(result.calls, /smoke .*\/install\/SleepReport.app/);
  assert.match(result.summary, /Install input archive SHA-256: `[a-f0-9]{64}`/);
  assert.match(result.summary, /Result: passed/);
});

test("fails and cleans up when Xcode exits unsuccessfully despite producing a bundle", (t) => {
  const result = runPilot(t, "build");
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Failed: Build simulator Release \(\d+ s, \d+ s total\)/);
  assert.match(result.summary, /Failed: Build simulator Release .*\s+Result: failed/);
  assert.doesNotMatch(result.calls, /smoke/);
});

test("keeps smoke failures private and reports their duration after a successful build", (t) => {
  const result = runPilot(t, "smoke");
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Finished: Build simulator Release/);
  assert.match(
    result.stdout,
    /Failed: Install, launch, and check the title and PID \(\d+ s, \d+ s total\)/,
  );
  assert.match(result.summary, /Result: failed/);
});
