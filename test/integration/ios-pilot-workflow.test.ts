import assert from "node:assert/strict";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = readFileSync(
  new URL("../../.github/workflows/ios-simulator-pilot.yml", import.meta.url),
  "utf8",
);
const [boundary, checkout] = workflow.split("\n      - uses: actions/checkout@");
assert.ok(boundary && checkout);

test("runs only by manual dispatch and uses the workflow's protected-main revision for both build and verification", () => {
  assert.match(workflow, /^on: workflow_dispatch\n\npermissions: \{\}$/mu);
  assert.match(
    boundary,
    /^    runs-on: >-\n      \$\{\{ github\.repository == 'd-ducluzeaud\/sleepreport' && github\.ref == 'refs\/heads\/main'\n      && github\.ref_protected && github\.sha == github\.workflow_sha && 'macos-26' \|\| 'ubuntu-24\.04' \}\}$/mu,
  );
  assert.equal(workflow.match(/uses: actions\/checkout@/gu)?.length, 1);
  assert.match(
    checkout,
    /^        with:\n          ref: \$\{\{ github\.sha \}\}\n          persist-credentials: false$/mu,
  );
  assert.match(
    workflow,
    /^        run: bash scripts\/ios-simulator-pilot\.sh "\$PWD" "\$GITHUB_SHA"$/mu,
  );
  assert.doesNotMatch(workflow, /\b(?:inputs|needs|secrets)\b/u);
});

test("rejects a foreign repository, a different or unprotected ref, and a mismatched workflow SHA before checkout", () => {
  const script = boundary.split("\n        run: |\n")[1];
  assert.ok(script);
  const sha = "a".repeat(64);
  const baseline = {
    GITHUB_REPOSITORY: "d-ducluzeaud/sleepreport",
    GITHUB_REF: "refs/heads/main",
    GITHUB_REF_PROTECTED: "true",
    GITHUB_SHA: sha,
    GITHUB_WORKFLOW_SHA: sha,
  };

  for (const [changes, status] of [
    [{}, 0],
    [{ GITHUB_REPOSITORY: "contributor/sleepreport" }, 1],
    [{ GITHUB_REF: "refs/heads/MAIN" }, 1],
    [{ GITHUB_REF: "refs/pull/6/merge" }, 1],
    [{ GITHUB_REF_PROTECTED: "false" }, 1],
    [{ GITHUB_SHA: "b".repeat(64) }, 1],
    [{ GITHUB_SHA: "", GITHUB_WORKFLOW_SHA: "" }, 1],
  ] as const) {
    const result: SpawnSyncReturns<string> = spawnSync(
      "bash",
      ["-e", "-o", "pipefail", "-c", script],
      {
        encoding: "utf8",
        env: { ...process.env, ...baseline, ...changes },
      },
    );
    assert.equal(result.error, undefined);
    assert.equal(result.status, status);
    if (status !== 0) {
      assert.match(result.stdout, /Dispatch this workflow from protected main/u);
    }
  }
});
