import assert from "node:assert/strict";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";

type Step = { run?: string; uses?: string };
type PilotWorkflow = {
  jobs: Record<string, { steps: Step[] }>;
};

const workflowSource = readFileSync(
  new URL("../../.github/workflows/ios-simulator-pilot.yml", import.meta.url),
  "utf8",
);
const workflow: PilotWorkflow = parse(workflowSource);

function assertPilotWorkflow(workflow: PilotWorkflow): void {
  const job = workflow.jobs.smoke;
  assert.ok(job);
  const [guard, checkout, setupNode] = job.steps;
  assert.ok(guard?.run && checkout && setupNode);
  assert.match(checkout.uses ?? "", /^actions\/checkout@[0-9a-f]{40}$/u);
  assert.match(setupNode.uses ?? "", /^actions\/setup-node@[0-9a-f]{40}$/u);

  // The whole configuration constrains inherited shell settings and step failure handling.
  assert.deepEqual(workflow, {
    name: "iOS Simulator Pilot",
    on: "workflow_dispatch",
    permissions: {},
    jobs: {
      smoke: {
        name: "iOS Simulator Pilot (advisory)",
        "runs-on":
          "${{ github.repository == 'd-ducluzeaud/sleepreport' && github.ref == 'refs/heads/main' && github.ref_protected && github.sha == github.workflow_sha && 'macos-26' || 'ubuntu-24.04' }}",
        "timeout-minutes": 30,
        permissions: { contents: "read" },
        steps: [
          { name: "Require exact protected main", shell: "bash", run: guard.run },
          { uses: checkout.uses, with: { ref: "${{ github.sha }}", "persist-credentials": false } },
          {
            uses: setupNode.uses,
            with: { "node-version-file": ".node-version", "package-manager-cache": false },
          },
          {
            name: "Build and verify iOS simulator app",
            env: { PILOT_BASE_SHA: "${{ github.sha }}" },
            shell: "bash",
            run: 'bash scripts/ios-simulator-pilot.sh "$PWD" "$GITHUB_SHA"',
          },
        ],
      },
    },
  });
}

test("runs the mandatory guard before the sole checkout of the manual protected-main workflow", () => {
  assertPilotWorkflow(workflow);
});

test("rejects an additional checkout with an override even when its YAML keys are quoted", () => {
  const changed: PilotWorkflow = parse(
    workflowSource +
      `\n      - "uses": "actions/checkout@${"a".repeat(40)}"\n        "if": always()\n`,
  );
  assert.throws(() => assertPilotWorkflow(changed), assert.AssertionError);
});

test("rejects shell startup overrides inherited by the guard", () => {
  const workflowEnv: PilotWorkflow = parse("env:\n  BASH_ENV: ./startup.sh\n" + workflowSource);
  const jobEnv: PilotWorkflow = parse(
    workflowSource.replace("  smoke:\n", "  smoke:\n    env:\n      BASH_ENV: ./startup.sh\n"),
  );
  assert.throws(() => assertPilotWorkflow(workflowEnv), assert.AssertionError);
  assert.throws(() => assertPilotWorkflow(jobEnv), assert.AssertionError);
});

test("rejects a foreign repository, a different or unprotected ref, and a mismatched workflow SHA before checkout", () => {
  const guardScript = workflow.jobs.smoke?.steps[0]?.run;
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
