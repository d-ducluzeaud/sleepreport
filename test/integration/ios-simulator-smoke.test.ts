import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

const uuid = "00000000-0000-0000-0000-000000000001";
const bundle = "test.sleepreport";
const list = `simctl spawn ${uuid} launchctl list`;
const terminate = `simctl terminate ${uuid} ${bundle}`;

function smoke(t: TestContext, scenario: string, mode = "--controlled-exit") {
  const work = mkdtempSync(join(tmpdir(), "sleepreport-smoke-"));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const app = join(work, "SleepReport.app");
  const scripts = join(work, "scripts");
  const temp = join(work, "tmp");
  for (const dir of [app, scripts, temp]) mkdirSync(dir);
  writeFileSync(join(app, "Info.plist"), "");
  writeFileSync(
    join(work, "app.json"),
    JSON.stringify({ expo: { ios: { bundleIdentifier: bundle } } }),
  );
  // Stub the absolute macOS tool path so the smoke control flow also runs on Linux.
  const source = readFileSync(
    new URL("../../scripts/ios-simulator-smoke.sh", import.meta.url),
    "utf8",
  );
  const script = join(scripts, "smoke.sh");
  writeFileSync(script, source.replace("/usr/libexec/PlistBuddy", "PlistBuddy"));

  function tool(name: string, body: string) {
    writeFileSync(join(work, name), `#!/bin/sh\nset -eu\n${body}\n`, { mode: 0o755 });
  }
  tool("PlistBuddy", 'echo "$BUNDLE"');
  tool("sleep", "exit 0");
  tool(
    "scripts/check-heading",
    `
    test -s "$1" || exit 2
    echo heading >> "$WORK/calls"
    case "$SCENARIO" in
      missed) exit 1 ;;
      vision) exit 42 ;;
      stale) exit 1 ;;
    esac`,
  );
  tool(
    "xcrun",
    `
    if [ "$1" = swiftc ]; then
      echo swiftc >> "$WORK/calls"
      cp "$WORK/scripts/check-heading" "$6"
      exit 0
    fi
    echo "$*" >> "$WORK/calls"
    case "$2" in
      install) ;;
      launch)
        if [ "$SCENARIO" = wrong-launch ]; then echo "other: 123"; else echo "$BUNDLE: 123"; fi ;;
      io)
        if [ "$SCENARIO" = stale ] && [ -f "$WORK/captured" ]; then exit 0; fi
        touch "$WORK/captured"
        echo pixels > "$5" ;;
      terminate)
        [ "$SCENARIO" != terminate ] || exit 42
        touch "$WORK/stopped" ;;
      spawn)
        if [ -f "$WORK/stopped" ]; then
          case "$SCENARIO" in
            empty) exit 0 ;;
            malformed) echo invalid; exit 0 ;;
          esac
        fi
        printf 'PID\\tStatus\\tLabel\\n'
        if [ -f "$WORK/stopped" ] && [ "$SCENARIO" = header ]; then exit 0; fi
        printf '%s\\t-9\\tcom.apple.inactive\\n' '-'
        printf '88\\t0\\tcom.apple.example\\n'
        label="UIKitApplication:$BUNDLE[81b0][rb-legacy]"
        if [ ! -f "$WORK/stopped" ]; then
          case "$SCENARIO" in
            gone) exit 0 ;;
            wrong-pid) echo "124 0 $label"; exit 0 ;;
            wrong-bundle) echo "123 0 UIKitApplication:$BUNDLE.other[81b0]"; exit 0 ;;
          esac
          echo "123 0 $label"
          if [ "$SCENARIO" = pre-error ]; then exit 42; fi
        else
          case "$SCENARIO" in
            post-error) exit 42 ;;
            bad-row) echo "? 0 $label" ;;
            alive) echo "123 0 $label" ;;
            delayed)
              if [ ! -f "$WORK/retry" ]; then echo "123 0 $label"; touch "$WORK/retry"; fi ;;
            restarted) echo "456 0 $label" ;;
            unexpected-pid) echo "123 0 unrelated" ;;
          esac
        fi ;;
      *) exit 99 ;;
    esac`,
  );
  const result = spawnSync("/bin/bash", [script, uuid, app, ...(mode ? [mode] : [])], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: [work, dirname(process.execPath), process.env.PATH].join(delimiter),
      WORK: work,
      BUNDLE: bundle,
      SCENARIO: scenario,
      TMPDIR: temp,
    },
  });
  assert.equal(result.error, undefined);
  assert.deepEqual(readdirSync(temp), []);
  const marker = join(scripts, "controlled-exit");
  const calls = join(work, "calls");
  return {
    ...result,
    marker: existsSync(marker) ? readFileSync(marker, "utf8") : null,
    calls: existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n") : [],
  };
}

for (const mode of ["", "--pilot"]) {
  test(`${mode || "standalone"} smoke requires the launched PID and never terminates the app`, (t) => {
    const result = smoke(t, "normal", mode);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.marker, null);
    assert.deepEqual(result.calls.slice(-2), ["heading", list]);
    assert.equal(result.calls.includes("swiftc"), !mode);
    assert.ok(!result.calls.includes(terminate));
    const gone = smoke(t, "gone", mode);
    assert.equal(gone.status, 1);
    assert.equal(gone.marker, null);
  });
}

test("controlled exit verifies the recognized launch before stopping only that app and observing its loss", (t) => {
  const result = smoke(t, "normal");
  assert.equal(result.status, 42, result.stderr);
  assert.equal(result.marker, "launched process exited\n");
  assert.equal(result.calls.length, 7);
  assert.ok(result.calls[0]?.startsWith(`simctl install ${uuid} `));
  assert.equal(result.calls[1], `simctl launch --terminate-running-process ${uuid} ${bundle}`);
  assert.ok(result.calls[2]?.startsWith(`simctl io ${uuid} screenshot `));
  assert.deepEqual(result.calls.slice(3), ["heading", list, terminate, list]);
  assert.match(result.stderr, /app process exited/);
});

test("rechecks a valid live reading while termination completes", (t) => {
  const result = smoke(t, "delayed");
  assert.equal(result.status, 42, result.stderr);
  assert.equal(result.marker, "launched process exited\n");
  assert.deepEqual(result.calls.slice(-4), [list, terminate, list, list]);
});

const beforeTermination = [
  "wrong-launch",
  "missed",
  "stale",
  "vision",
  "gone",
  "wrong-pid",
  "wrong-bundle",
  "pre-error",
];
const afterTermination = [
  "terminate",
  "post-error",
  "empty",
  "header",
  "malformed",
  "bad-row",
  "alive",
  "restarted",
  "unexpected-pid",
];
for (const scenario of [...beforeTermination, ...afterTermination]) {
  test(`controlled exit cannot count ${scenario} as process loss`, (t) => {
    const result = smoke(t, scenario);
    assert.equal(result.status, scenario === "missed" ? 1 : 2);
    assert.equal(result.marker, null);
    assert.equal(result.calls.includes(terminate), afterTermination.includes(scenario));
    if (scenario === "missed" || scenario === "stale") {
      assert.equal(
        result.calls.filter((call) => call === "heading").length,
        scenario === "missed" ? 15 : 1,
      );
    }
    if (scenario === "terminate") assert.equal(result.calls.at(-1), terminate);
  });
}
