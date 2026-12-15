import assert from "node:assert/strict";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isMap, parseDocument } from "yaml";

const workflow = parseDocument(readFileSync(".github/workflows/ci.yml", "utf8"));
assert.deepEqual(workflow.errors, []);
const groups = ["harness", "report-review-input"];

function job(name: string): unknown {
  const definition = workflow.getIn(["jobs", name]);
  assert.ok(isMap(definition));
  return definition.toJSON();
}

test("local verification runs the same mutation groups in order and requires all three suites", () => {
  const manifest: unknown = JSON.parse(readFileSync("package.json", "utf8"));
  assert.partialDeepStrictEqual(manifest, {
    scripts: {
      verify: "npm run verify:code && npm run test:mutation",
      "test:mutation": groups.map((group) => `npm run test:mutation:${group}`).join(" && "),
      "test:mutation:harness": "stryker run",
      "test:mutation:report-review-input":
        "stryker run scripts/stryker-report.config.mjs && stryker run scripts/stryker-review-input.config.mjs",
    },
  });
});

test("CI runs both mandatory mutation groups independently with ten minutes each", () => {
  const steps = ["jobs", "verification", "steps"];
  const checkout = workflow.getIn([...steps, 0, "uses"]);
  const setup = workflow.getIn([...steps, 1, "uses"]);
  assert.ok(typeof checkout === "string" && typeof setup === "string");
  assert.match(checkout, /^actions\/checkout@[0-9a-f]{40}$/u);
  assert.match(setup, /^actions\/setup-node@[0-9a-f]{40}$/u);
  for (const group of groups) {
    assert.deepEqual(job(`mutation-${group}`), {
      name: `Mutation tests (${group})`,
      "runs-on": "ubuntu-24.04",
      "timeout-minutes": 10,
      steps: [
        { uses: checkout, with: { "persist-credentials": false } },
        {
          uses: setup,
          with: { "node-version-file": ".node-version", "package-manager-cache": false },
        },
        { run: "npm ci --ignore-scripts --no-audit" },
        { run: `npm run test:mutation:${group}` },
      ],
    });
  }
});

test("Quality checks verification and both mutation jobs separately", () => {
  const run = workflow.getIn(["jobs", "quality", "steps", 0, "run"]);
  assert.ok(typeof run === "string");
  assert.deepEqual(job("quality"), {
    name: "Quality",
    needs: ["verification", "mutation-harness", "mutation-report-review-input"],
    if: "${{ always() }}",
    "runs-on": "ubuntu-24.04",
    "timeout-minutes": 5,
    permissions: {},
    steps: [
      {
        name: "Require verification and all mutation groups to pass",
        env: {
          VERIFICATION_RESULT: "${{ needs.verification.result }}",
          HARNESS_RESULT: "${{ needs.mutation-harness.result }}",
          REPORT_REVIEW_INPUT_RESULT: "${{ needs.mutation-report-review-input.result }}",
        },
        run,
      },
    ],
  });
});

test("Quality passes only when all three results are successful", () => {
  const run = workflow.getIn(["jobs", "quality", "steps", 0, "run"]);
  assert.ok(typeof run === "string");
  const results = ["success", "failure", "cancelled", "skipped", "", undefined];
  for (const verification of results) {
    for (const harness of results) {
      for (const reportReviewInput of results) {
        const result: SpawnSyncReturns<Buffer> = spawnSync("bash", ["-e", "-c", run], {
          env: {
            VERIFICATION_RESULT: verification,
            HARNESS_RESULT: harness,
            REPORT_REVIEW_INPUT_RESULT: reportReviewInput,
          },
          timeout: 5000,
        });
        if (result.error) throw result.error;
        const inputs = [verification, harness, reportReviewInput];
        const expected = inputs.every((value) => value === "success") ? 0 : 1;
        assert.equal(result.status, expected, JSON.stringify(inputs));
      }
    }
  }
});
