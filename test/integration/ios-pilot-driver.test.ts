import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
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

type Failure =
  | "selection"
  | "create"
  | "build"
  | "smoke"
  | "negative-success"
  | "negative-error"
  | "negative-missing"
  | "negative-malformed"
  | "negative-stale"
  | "cleanup"
  | "scratch"
  | "metadata"
  | "version"
  | "lock"
  | "archive"
  | "shasum";

function runPilot(t: TestContext, failure?: Failure) {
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
     marker="$(dirname "$0")/controlled-exit"
     if [ "$3" = --pilot ]; then
       if [ "$FAILURE" = negative-stale ]; then echo "launched process exited" > "$marker"; fi
       exit "$SMOKE_STATUS"
     fi
     [ "$3" = --controlled-exit ] || exit 1
     echo "launched process exited"
     case "$FAILURE" in
       negative-missing|negative-stale) exit 42 ;;
       negative-malformed) echo "launched process exited" > "$marker"; echo extra >> "$marker"; exit 42 ;;
     esac
     echo "launched process exited" > "$marker"
     case "$FAILURE" in
       negative-success) exit 0 ;;
       negative-error) exit 1 ;;
       *) exit 42 ;;
     esac`,
  );

  function tool(name: string, body: string) {
    writeFileSync(join(work, name), `#!/bin/sh\nset -eu\n${body}\n`, { mode: 0o755 });
  }

  tool(
    "git",
    `case "$3 $4" in
    "rev-parse --show-toplevel") echo "$2" ;;
    "rev-parse HEAD") echo "${sha}" ;;
    "show ${sha}:app.json") echo '{"expo":{"ios":{"bundleIdentifier":"test.example"}}}' ;;
    "status --porcelain") ;;
    *) exit 1 ;;
  esac`,
  );
  tool(
    "node",
    `case "$1" in
      --test) touch "$WORK/preflight" ;;
      --version) echo sensitive-output >&2; echo "$NODE_VERSION" ;;
      *) exec "$NODE" "$@" ;;
    esac`,
  );
  tool(
    "jq",
    `cat >/dev/null
    device=com.apple.CoreSimulator.SimDeviceType.iPhone-16
    if [ "$FAILURE" = selection ]; then device="$device/sensitive-output"; fi
    printf 'com.apple.CoreSimulator.SimRuntime.iOS-18-6\\t%s\\t18.6\\n' "$device"`,
  );
  tool(
    "xcrun",
    `echo "$*" >> "$WORK/calls"
    echo sensitive-output >&2
    if [ "$2" = boot ]; then echo sensitive-output; fi
    if [ "$2" = create ]; then
      echo "${simulator}"
      if [ "$FAILURE" = create ]; then exit 44; fi
    fi
    if [ "$2" = delete ] && [ "$FAILURE" = cleanup ]; then exit 1; fi`,
  );
  tool(
    "npm",
    `mkdir -p node_modules/.bin
    printf '#!/bin/sh\\nmkdir ios\\n' > node_modules/.bin/expo
    chmod +x node_modules/.bin/expo`,
  );
  tool(
    "pod",
    `if [ "$1" = --version ]; then
      echo sensitive-output >&2
      echo "$POD_VERSION"
      if [ "$FAILURE" = version ]; then exit 42; fi
    else
      echo lock > ios/Podfile.lock
    fi`,
  );
  tool("ditto", 'echo "ditto $*" >> "$WORK/calls"; if [ "$1" = -c ]; then echo archive > "$5"; fi');
  if (failure === "scratch") {
    tool(
      "rm",
      `[ "$#" -eq 3 ] && [ "$1" = -rf ] && [ "$2" = -- ] || exit 2
      case "$3" in
        "$WORK"/sleepreport-pilot.??????)
          echo "$3" > "$WORK/removal-target"
          echo "sensitive-output $3" >&2
          exit 1 ;;
        *) exit 2 ;;
      esac`,
    );
  }
  if (failure === "lock" || failure === "archive" || failure === "shasum") {
    tool(
      "shasum",
      `echo sensitive-output >&2
      if [ "$FAILURE" = lock ]; then
        echo invalid
      elif [ "$PWD" = "$WORK/candidate" ]; then
        echo "${"e".repeat(64)}  -"
      else
        echo "${"f".repeat(64)}  -"
        if [ "$FAILURE" = shasum ]; then exit 43; fi
        echo ::warning::sensitive-output
      fi`,
    );
  }
  tool(
    "xcodebuild",
    `if [ "$1" = -version ]; then echo sensitive-output >&2; echo "$XCODE_VERSION"; exit 0; fi
    echo "$*" >> "$WORK/calls"
    test -f "$WORK/preflight" || exit 1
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
  writeFileSync(summaryPath, "existing-summary\n");
  const invalid = failure === "metadata";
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
      FAILURE: failure ?? "",
      ImageOS:
        failure === "version"
          ? undefined
          : invalid
            ? "macos26\n::warning::sensitive-output"
            : "macos-26-arm64",
      ImageVersion: invalid ? "20261207.0551.1/sensitive-output" : "20261207.0551.1",
      XCODE_VERSION: invalid
        ? "Xcode 27.2\nBuild version 27B52\nsensitive-output"
        : "Xcode 27.2\nBuild version 27B52",
      NODE_VERSION: invalid ? "v24.22.3\n::warning::sensitive-output" : "v24.22.3",
      POD_VERSION: invalid ? "1.17.0-sensitive-output" : "1.17.0",
      PILOT_BASE_SHA: "b".repeat(64),
      GITHUB_SHA: "c".repeat(40),
      GITHUB_ACTIONS: failure === "negative-malformed" ? "false" : "true",
      GITHUB_RUN_ID: "71",
      GITHUB_RUN_ATTEMPT: "2",
      GITHUB_STEP_SUMMARY: summaryPath,
    },
  });
  assert.equal(result.error, undefined);
  const calls = failure === "version" ? "" : readFileSync(join(work, "calls"), "utf8");
  const summary = readFileSync(summaryPath, "utf8");
  assert.doesNotMatch(result.stdout + result.stderr, /existing-summary/);
  const output = result.stdout + result.stderr + summary;
  assert.doesNotMatch(output, /sensitive-output|\/private\/path|::warning::/);
  assert.ok(!output.includes(work));
  if (failure === "selection" || failure === "create") {
    const expectedCalls = ["simctl list runtimes --json"];
    if (failure === "create") {
      expectedCalls.push(
        "simctl create SleepReport-Pilot-71-2 com.apple.CoreSimulator.SimDeviceType.iPhone-16 com.apple.CoreSimulator.SimRuntime.iOS-18-6",
      );
    }
    assert.deepEqual(calls.trim().split("\n"), expectedCalls);
    assert.doesNotMatch(output, /Install JavaScript dependencies/);
  } else if (failure !== "version") {
    assert.match(
      calls,
      new RegExp(`simctl shutdown ${simulator}\\nsimctl delete ${simulator}\\n$`),
    );
  }
  const expected = result.status === 0 ? "passed" : "failed";
  const resultLine = summary.match(/^Result: .*$/gm);
  assert.equal(resultLine?.length, 1);
  assert.match(resultLine[0], new RegExp(`^Result: ${expected} \\(\\d+ s total\\)`));
  assert.deepEqual(result.stdout.match(/^Pilot: Result: .*$/gm), [`Pilot: ${resultLine[0]}`]);
  const remaining = readdirSync(work).filter((name) => name.startsWith("sleepreport-pilot."));
  if (failure === "scratch") {
    assert.equal(result.stderr, "Could not remove the pilot scratch directory.\n");
    assert.equal(remaining.length, 1);
    assert.ok(remaining[0]);
    assert.equal(
      readFileSync(join(work, "removal-target"), "utf8").trim(),
      join(work, remaining[0]),
    );
    assert.ok(!output.includes(remaining[0]));
  } else {
    assert.doesNotMatch(output, /Could not remove the pilot scratch directory/);
    assert.deepEqual(remaining, []);
  }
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
  const stages = result.calls
    .split("\n")
    .filter((line) => /^(?:-workspace|ditto|swiftc|smoke) /.test(line));
  assert.deepEqual(
    stages.map((line) => line.split(" ")[0]),
    ["-workspace", "ditto", "ditto", "swiftc", "smoke", "smoke"],
  );
  assert.match(
    stages[4] ?? "",
    new RegExp(`^smoke ${simulator} .*/install/SleepReport\\.app --pilot$`),
  );
  assert.equal(stages[5], stages[4]?.replace("--pilot", "--controlled-exit"));
  assert.match(
    result.stdout,
    /Finished: Verify controlled exit after heading recognition \(\d+ s, \d+ s total\)/,
  );
  assert.match(result.summary, /- Verify controlled exit after heading recognition: \d+ s/);
  assert.doesNotMatch(result.stdout + result.summary, /launched process exited/);
  const digest = (data: string) => createHash("sha256").update(data).digest("hex");
  const fields = [
    "Pull request: main baseline",
    `Candidate: ${sha}`,
    `Base: ${"b".repeat(64)}`,
    `Workflow: ${"c".repeat(40)}`,
    "Run ID: 71 (attempt 2)",
    "Runner image: macos-26-arm64 (20261207.0551.1)",
    "Xcode: Xcode 27.2 Build version 27B52",
    "Node: v24.22.3",
    "CocoaPods: 1.17.0",
    "Candidate bundle identifier: test.example",
    "Simulator: com.apple.CoreSimulator.SimDeviceType.iPhone-16 (iOS 18.6)",
    `Generated Podfile.lock SHA-256: ${digest("lock\n")}`,
    `Install input archive SHA-256: ${digest("archive\n")}`,
  ];
  assert.deepEqual(
    result.stdout.match(/^Pilot: (?!Result:).*$/gm),
    fields.map((field) => `Pilot: ${field}`),
  );
  const summary = result.summary.replaceAll("`", "").split("\n");
  for (const field of fields) assert.ok(summary.includes(`- ${field}`), field);
  assert.match(result.summary, /Result: passed/);
});

test("retains the validated simulator selection when creation fails despite returning a UUID", (t) => {
  const result = runPilot(t, "create");
  assert.equal(result.status, 44);
  assert.equal(result.stderr, "Simulator creation failed.\n");
  const selection = "com.apple.CoreSimulator.SimDeviceType.iPhone-16 (iOS 18.6)";
  assert.deepEqual(result.stdout.match(/^Pilot: Simulator: .*$/gm), [
    `Pilot: Simulator: ${selection}`,
  ]);
  assert.deepEqual(result.summary.match(/^- Simulator: .*$/gm), [`- Simulator: \`${selection}\``]);
  assert.ok(!(result.stdout + result.summary).includes(simulator));
});

test("rejects an invalid selection before recording it or creating a simulator", (t) => {
  const result = runPilot(t, "selection");
  assert.equal(result.status, 1);
  assert.equal(result.stderr, "Unexpected simulator identifiers.\n");
  assert.doesNotMatch(result.stdout + result.summary, /Simulator:|CoreSimulator|18\.6/);
});

test("fails and cleans up when Xcode exits unsuccessfully despite producing a bundle", (t) => {
  const result = runPilot(t, "build");
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Failed: Build simulator Release \(\d+ s, \d+ s total\)/);
  assert.match(result.summary, /Failed: Build simulator Release .*\s+Result: failed/);
  assert.doesNotMatch(result.calls, /smoke/);
  assert.match(result.stdout, /Pilot: Generated Podfile.lock SHA-256: [a-f0-9]{64}/);
  assert.doesNotMatch(result.stdout + result.summary, /Install input archive SHA-256/);
});

test("keeps smoke failures private and reports their duration after a successful build", (t) => {
  const result = runPilot(t, "smoke");
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Finished: Build simulator Release/);
  assert.doesNotMatch(result.calls, /--controlled-exit/);
  assert.match(
    result.stdout,
    /Failed: Install, launch, and check the title and PID \(\d+ s, \d+ s total\)/,
  );
  assert.match(result.summary, /Result: failed/);
});

test("replaces unexpected runner and tool output without publishing any part of it", (t) => {
  const result = runPilot(t, "metadata");
  assert.equal(result.status, 0);
  for (const text of [result.summary.replaceAll("`", ""), result.stdout]) {
    assert.match(text, /Runner image: unavailable \(unavailable\)/);
    assert.match(text, /Xcode: unavailable/);
    assert.match(text, /Node: unavailable/);
    assert.match(text, /CocoaPods: unavailable/);
  }
});

test("retains prior evidence when a version probe fails despite returning valid output", (t) => {
  const result = runPilot(t, "version");
  assert.equal(result.status, 42);
  assert.match(result.stdout, /Pilot: Runner image: unavailable \(20261207\.0551\.1\)/);
  assert.match(result.stdout, /Pilot: Node: v24\.22\.3/);
  assert.doesNotMatch(result.stdout + result.summary, /CocoaPods: 1\.17\.0/);
});

for (const stage of ["lock", "archive"] as const) {
  test(`rejects a malformed ${stage} digest before installation`, (t) => {
    const result = runPilot(t, stage);
    assert.equal(result.status, 1);
    assert.doesNotMatch(result.calls, /smoke/);
    assert.doesNotMatch(result.stdout + result.summary, /Install input archive SHA-256/);
    if (stage === "lock") {
      assert.doesNotMatch(result.stdout + result.summary, /Generated Podfile.lock SHA-256/);
    } else {
      assert.match(result.stdout, /Pilot: Generated Podfile.lock SHA-256: e{64}/);
    }
  });
}

test("rejects a valid-looking archive digest when shasum exits unsuccessfully", (t) => {
  const result = runPilot(t, "shasum");
  assert.equal(result.status, 43);
  assert.doesNotMatch(result.stdout + result.summary, /Install input archive SHA-256|f{64}/);
  assert.doesNotMatch(result.calls, /smoke/);
});

test("reports failure after a successful smoke check if simulator cleanup fails", (t) => {
  const result = runPilot(t, "cleanup");
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Finished: Install, launch, and check the title and PID/);
  assert.match(result.stderr, /Could not delete the dedicated pilot simulator/);
});

test("reports failure after a successful smoke check if scratch removal fails", (t) => {
  const result = runPilot(t, "scratch");
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Finished: Install, launch, and check the title and PID/);
  assert.doesNotMatch(result.stderr, /Could not delete the dedicated pilot simulator/);
});

for (const failure of [
  "negative-success",
  "negative-error",
  "negative-missing",
  "negative-malformed",
  "negative-stale",
] as const) {
  test(`rejects ${failure} without disclosing private output and cleans up`, (t) => {
    const result = runPilot(t, failure);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /Finished: Install, launch, and check the title and PID/);
    assert.match(result.stdout, /Failed: Verify controlled exit after heading recognition/);
    assert.match(
      result.summary,
      /Failed: Verify controlled exit after heading recognition .*\s+Result: failed/,
    );
    assert.doesNotMatch(result.stdout + result.stderr + result.summary, /launched process exited/);
  });
}
