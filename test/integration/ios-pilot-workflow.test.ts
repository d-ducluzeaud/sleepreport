import assert from "node:assert/strict";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = readFileSync(
  new URL("../../.github/workflows/ios-simulator-pilot.yml", import.meta.url),
  "utf8",
);

test("rejects prior-attempt preflight outputs before checkout or macOS allocation", () => {
  const [preflight, smoke] = workflow.split("\n  smoke:\n");
  assert.ok(preflight);
  assert.ok(smoke);
  assert.match(
    preflight,
    /^    outputs:\n      attempt: \$\{\{ steps\.revision\.outputs\.attempt \}\}/mu,
  );
  assert.match(
    smoke,
    /^    runs-on: \$\{\{ needs\.preflight\.outputs\.attempt == github\.run_attempt && 'macos-26' \|\| 'ubuntu-24\.04' \}\}$/mu,
  );

  const firstStep = smoke.split("\n      - ")[1];
  assert.ok(firstStep);
  assert.match(firstStep, /^name: Require current preflight attempt\n/u);
  assert.match(
    firstStep,
    /PILOT_PREFLIGHT_ATTEMPT: \$\{\{ needs\.preflight\.outputs\.attempt \}\}/u,
  );
  const script = firstStep.split("\n        run: |\n")[1];
  assert.ok(script);

  for (const [resolved, current, expected] of [
    ["2", "2", 0],
    ["1", "2", 1],
    ["", "2", 1],
    ["", "", 1],
  ] as const) {
    const result: SpawnSyncReturns<string> = spawnSync(
      "bash",
      ["-e", "-o", "pipefail", "-c", script],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          PILOT_PREFLIGHT_ATTEMPT: resolved,
          GITHUB_RUN_ATTEMPT: current,
        },
      },
    );
    assert.equal(result.error, undefined);
    assert.equal(result.status, expected);
    if (expected !== 0) {
      assert.match(result.stdout, /Re-run all workflow jobs/u);
    }
  }
});
