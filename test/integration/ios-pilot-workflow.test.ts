import assert from "node:assert/strict";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseDocument, type Document } from "yaml";

const workflowSource = readFileSync(
  new URL("../../.github/workflows/ios-simulator-pilot.yml", import.meta.url),
  "utf8",
);
const workflow = parseDocument(workflowSource);

function assertPilotWorkflow(workflow: Document): string {
  assert.deepEqual(workflow.errors, []);
  const steps = ["jobs", "smoke", "steps"];
  const guard = workflow.getIn([...steps, 0, "run"]);
  const checkout = workflow.getIn([...steps, 1, "uses"]);
  const setupNode = workflow.getIn([...steps, 2, "uses"]);
  assert.ok(typeof guard === "string" && guard.length > 0);
  assert.ok(typeof checkout === "string" && typeof setupNode === "string");
  assert.match(checkout, /^actions\/checkout@[0-9a-f]{40}$/u);
  assert.match(setupNode, /^actions\/setup-node@[0-9a-f]{40}$/u);

  // The whole configuration constrains inherited shell settings and step failure handling.
  const config: unknown = workflow.toJS();
  assert.deepEqual(config, {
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
          { name: "Require exact protected main", shell: "bash", run: guard },
          { uses: checkout, with: { ref: "${{ github.sha }}", "persist-credentials": false } },
          {
            uses: setupNode,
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
  return guard;
}

test("runs the mandatory guard before the sole checkout of the manual protected-main workflow", () => {
  assertPilotWorkflow(workflow);
});

test("rejects an additional checkout with an override even when its YAML keys are quoted", () => {
  const changed = parseDocument(
    workflowSource +
      `\n      - "uses": "actions/checkout@${"a".repeat(40)}"\n        "if": always()\n`,
  );
  assert.throws(() => assertPilotWorkflow(changed), assert.AssertionError);
});

test("rejects shell startup overrides inherited by the guard", () => {
  const workflowEnv = parseDocument("env:\n  BASH_ENV: ./startup.sh\n" + workflowSource);
  const jobEnv = parseDocument(
    workflowSource.replace("  smoke:\n", "  smoke:\n    env:\n      BASH_ENV: ./startup.sh\n"),
  );
  assert.throws(() => assertPilotWorkflow(workflowEnv), assert.AssertionError);
  assert.throws(() => assertPilotWorkflow(jobEnv), assert.AssertionError);
});

test("rejects a foreign repository, a different or unprotected ref, and a mismatched workflow SHA before checkout", () => {
  const guardScript = assertPilotWorkflow(workflow);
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
