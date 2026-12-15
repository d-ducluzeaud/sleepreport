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
  assert.deepEqual(job("mutation"), {
    name: "Mutation tests (${{ matrix.group }})",
    "runs-on": "ubuntu-24.04",
    "timeout-minutes": 10,
    strategy: { "fail-fast": false, matrix: { group: groups } },
    steps: [
      { uses: checkout, with: { "persist-credentials": false } },
      {
        uses: setup,
        with: { "node-version-file": ".node-version", "package-manager-cache": false },
      },
      { run: "npm ci --ignore-scripts --no-audit" },
      { run: "npm run test:mutation:${{ matrix.group }}" },
    ],
  });
});

test("Quality requires success from verification and the whole mutation matrix", () => {
  const run = workflow.getIn(["jobs", "quality", "steps", 0, "run"]);
  assert.ok(typeof run === "string");
  assert.deepEqual(job("quality"), {
    name: "Quality",
    needs: ["verification", "mutation"],
    if: "${{ always() }}",
    "runs-on": "ubuntu-24.04",
    "timeout-minutes": 5,
    permissions: {},
    steps: [
      {
        name: "Require verification and all mutation groups to pass",
        env: {
          VERIFICATION_RESULT: "${{ needs.verification.result }}",
          MUTATION_RESULT: "${{ needs.mutation.result }}",
        },
        run,
      },
    ],
  });

  const results = ["success", "failure", "cancelled", "skipped", "", undefined];
  for (const verification of results) {
    for (const mutation of results) {
      const result: SpawnSyncReturns<Buffer> = spawnSync("bash", ["-e", "-c", run], {
        env: { VERIFICATION_RESULT: verification, MUTATION_RESULT: mutation },
        timeout: 5000,
      });
      if (result.error) throw result.error;
      const expected = verification === "success" && mutation === "success" ? 0 : 1;
      assert.equal(result.status, expected, `verification=${verification} mutation=${mutation}`);
    }
  }
});
