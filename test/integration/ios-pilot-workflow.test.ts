import assert from "node:assert/strict";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";

type Step = { run?: string; uses?: string };
type PilotWorkflow = {
  on: unknown;
  permissions: unknown;
  jobs: Record<string, { "runs-on": string; steps: Step[] }>;
};

const workflowSource = readFileSync(
  new URL("../../.github/workflows/ios-simulator-pilot.yml", import.meta.url),
  "utf8",
);
const workflow: PilotWorkflow = parse(workflowSource);
const job = workflow.jobs.smoke;
assert.ok(job);

function assertGuardBeforeCheckout(steps: Step[]): void {
  const [guard, checkout] = steps;
  assert.ok(guard && checkout);
  assert.ok(guard.run);

  // The foreground guard must fail the step so checkout inherits the default success condition.
  assert.deepEqual(guard, { name: "Require exact protected main", shell: "bash", run: guard.run });
  assert.equal(
    steps.filter((step) => step.uses?.toLowerCase().startsWith("actions/checkout@")).length,
    1,
    "The pilot must contain exactly one checkout",
  );
  assert.match(checkout.uses ?? "", /^actions\/checkout@[0-9a-f]{40}$/u);
  assert.deepEqual(checkout, {
    uses: checkout.uses,
    with: { ref: "${{ github.sha }}", "persist-credentials": false },
  });
}

test("runs the mandatory guard before the sole checkout of the manual protected-main workflow", () => {
  assert.equal(workflow.on, "workflow_dispatch");
  assert.deepEqual(workflow.permissions, {});
  assert.deepEqual(Object.keys(workflow.jobs), ["smoke"]);
  assert.equal(
    job["runs-on"],
    "${{ github.repository == 'd-ducluzeaud/sleepreport' && github.ref == 'refs/heads/main' && github.ref_protected && github.sha == github.workflow_sha && 'macos-26' || 'ubuntu-24.04' }}",
  );
  assertGuardBeforeCheckout(job.steps);
  assert.ok(
    job.steps.some(
      (step) => step.run === 'bash scripts/ios-simulator-pilot.sh "$PWD" "$GITHUB_SHA"',
    ),
  );
  assert.doesNotMatch(JSON.stringify(workflow), /\b(?:inputs|needs|secrets)\b/u);
});

test("rejects an additional checkout with an override even when its YAML keys are quoted", () => {
  const changed: PilotWorkflow = parse(
    workflowSource +
      `      - "uses": "actions/checkout@${"a".repeat(40)}"\n        "if": always()\n`,
  );
  const changedJob = changed.jobs.smoke;
  assert.ok(changedJob);
  assert.throws(() => assertGuardBeforeCheckout(changedJob.steps), /exactly one checkout/u);
});

test("rejects a foreign repository, a different or unprotected ref, and a mismatched workflow SHA before checkout", () => {
  const guardScript = job.steps[0]?.run;
  assert.ok(guardScript);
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
    [{ GITHUB_REF: "refs/heads/codex/alternate" }, 1],
    [{ GITHUB_REF: "refs/heads/codex/alternate", GITHUB_REF_PROTECTED: "false" }, 1],
    [{ GITHUB_REF: "refs/pull/6/merge" }, 1],
    [{ GITHUB_REF_PROTECTED: "false" }, 1],
    [{ GITHUB_SHA: "b".repeat(64) }, 1],
    [{ GITHUB_SHA: "", GITHUB_WORKFLOW_SHA: "" }, 1],
  ] as const) {
    const result: SpawnSyncReturns<string> = spawnSync(
      "bash",
      ["-e", "-o", "pipefail", "-c", guardScript],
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
