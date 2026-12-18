import assert from "node:assert/strict";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isMap, parseDocument, type Document } from "yaml";

const workflow = parseDocument(readFileSync(".github/workflows/ci.yml", "utf8"));
assert.deepEqual(workflow.errors, []);
const groups = ["harness", "report-review-input"];

function job(name: string, document: Document = workflow): unknown {
  const definition = document.getIn(["jobs", name]);
  assert.ok(isMap(definition), name);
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

function nodeSteps() {
  const steps = ["jobs", "verification", "steps"];
  const checkout = workflow.getIn([...steps, 0, "uses"]);
  const setup = workflow.getIn([...steps, 1, "uses"]);
  assert.ok(typeof checkout === "string" && typeof setup === "string");
  assert.match(checkout, /^actions\/checkout@[0-9a-f]{40}$/u);
  assert.match(setup, /^actions\/setup-node@[0-9a-f]{40}$/u);
  return [
    { uses: checkout, with: { "persist-credentials": false } },
    { uses: setup, with: { "node-version-file": ".node-version", "package-manager-cache": false } },
  ];
}

function assertSecurityJobs(document: Document) {
  const permissions = document.get("permissions");
  assert.ok(isMap(permissions));
  assert.deepEqual(permissions.toJSON(), { contents: "read" });
  const runner = { "runs-on": "ubuntu-24.04", "timeout-minutes": 10 };
  assert.deepEqual(job("dependency", document), {
    name: "Dependency audit",
    ...runner,
    steps: [
      ...nodeSteps(),
      { run: "npm audit --audit-level=high --registry=https://registry.npmjs.org" },
    ],
  });
  const run = document.getIn(["jobs", "secrets", "steps", 1, "run"]);
  assert.ok(typeof run === "string");
  assert.deepEqual(job("secrets", document), {
    name: "Secret scan",
    ...runner,
    steps: [
      {
        uses: workflow.getIn(["jobs", "verification", "steps", 0, "uses"]),
        with: { "fetch-depth": 0, "persist-credentials": false },
      },
      {
        name: "Scan tracked files and commits",
        env: {
          BEFORE: "${{ github.event.pull_request.base.sha || github.event.before }}",
          AFTER: "${{ github.sha }}",
        },
        run,
      },
    ],
  });
  const lines = run
    .trim()
    .split("\n")
    .map((line) => line.trim());
  assert.equal(lines[0], "set -euo pipefail");
  for (const command of [
    '"$scanner/gitleaks" dir "${args[@]}" .',
    '"$scanner/gitleaks" git "${args[@]}" .',
    '"$scanner/gitleaks" git "${args[@]}" --log-opts "$BEFORE..$AFTER" .',
  ]) {
    assert.ok(lines.includes(command), command);
  }
}

test("High-severity audit and full secret scans must run and propagate failures", () => {
  assertSecurityJobs(workflow);
  const scan = ["jobs", "secrets", "steps", 1, "run"];
  const script = workflow.getIn(scan);
  assert.ok(typeof script === "string");
  for (const [path, value] of [
    [["jobs", "dependency", "continue-on-error"], true],
    [["jobs", "dependency", "steps", 2, "if"], false],
    [["jobs", "secrets", "if"], false],
    [["jobs", "secrets", "steps", 1, "continue-on-error"], true],
    [scan, script.replace(" dir ", " ")],
    [scan, script.replace("--log-opts", "")],
  ] as const) {
    const changed = workflow.clone();
    changed.setIn(path, value);
    assert.throws(() => assertSecurityJobs(changed), assert.AssertionError, path.join("."));
  }
});

const shards = ["fixer-patch", "review-policy", "validate-fixtures"];

test("CI splits the entire local harness into independent ten-minute jobs", () => {
  const config: unknown = JSON.parse(readFileSync("stryker.config.json", "utf8"));
  assert.ok(config && typeof config === "object" && "mutate" in config);
  assert.deepEqual(config.mutate, [`scripts/{${shards.join(",")}}.ts`]);
  assert.partialDeepStrictEqual(config, {
    testRunner: "command",
    commandRunner: {
      command: 'node --test "scripts/**/*.test.ts" test/integration/validate-fixtures.test.ts',
    },
    thresholds: { break: 85 },
  });

  const mutations = [
    ...shards.map((file) => ({
      group: `harness-${file}`,
      run: `npm run test:mutation:harness -- --mutate scripts/${file}.ts`,
    })),
    { group: "report-review-input", run: "npm run test:mutation:report-review-input" },
  ];
  for (const { group, run } of mutations) {
    assert.deepEqual(job(`mutation-${group}`), {
      name: `Mutation tests (${group})`,
      "runs-on": "ubuntu-24.04",
      "timeout-minutes": 10,
      steps: [...nodeSteps(), { run: "npm ci --ignore-scripts --no-audit" }, { run }],
    });
  }
});

function qualityScript() {
  const run = workflow.getIn(["jobs", "quality", "steps", 0, "run"]);
  assert.ok(typeof run === "string");
  return run;
}

const requiredJobs = {
  verification: "VERIFICATION_RESULT",
  dependency: "DEPENDENCY_RESULT",
  secrets: "SECRETS_RESULT",
  "mutation-harness-fixer-patch": "FIXER_PATCH_RESULT",
  "mutation-harness-review-policy": "REVIEW_POLICY_RESULT",
  "mutation-harness-validate-fixtures": "VALIDATE_FIXTURES_RESULT",
  "mutation-report-review-input": "REPORT_REVIEW_INPUT_RESULT",
};

test("Quality requires each upstream result, even after failures or cancellations", () => {
  assert.equal(workflow.getIn(["jobs", "verification", "name"]), "Verification");
  const jobs = workflow.get("jobs");
  assert.ok(isMap(jobs));
  assert.deepEqual(
    jobs.items.map(({ key }) => String(key)).sort(),
    [...Object.keys(requiredJobs), "quality"].sort(),
  );
  const run = qualityScript();
  assert.deepEqual(job("quality"), {
    name: "Quality",
    needs: Object.keys(requiredJobs),
    if: "${{ always() }}",
    "runs-on": "ubuntu-24.04",
    "timeout-minutes": 5,
    permissions: {},
    steps: [
      {
        name: "Require every CI job to succeed",
        env: Object.fromEntries(
          Object.entries(requiredJobs).map(([id, variable]) => [
            variable,
            "${{ needs." + id + ".result }}",
          ]),
        ),
        run,
      },
    ],
  });
});

test("Quality accepts only success for every job and blocks mixed failures", () => {
  const run = qualityScript();
  const variables = Object.values(requiredJobs);
  const successful = Object.fromEntries(variables.map((name) => [name, "success"]));

  function check(overrides: Record<string, string | undefined>, expected: number) {
    const result: SpawnSyncReturns<Buffer> = spawnSync("bash", ["-e", "-c", run], {
      env: { ...successful, ...overrides },
      timeout: 5000,
    });
    if (result.error) throw result.error;
    assert.equal(
      result.status,
      expected,
      JSON.stringify(overrides, (_, value: unknown) => value ?? "<missing>"),
    );
  }

  check({}, 0);
  for (const name of variables) {
    for (const value of [
      "failure",
      "cancelled",
      "skipped",
      "unknown",
      "SUCCESS",
      "success ",
      "",
      undefined,
    ]) {
      check({ [name]: value }, 1);
    }
  }
  check({ DEPENDENCY_RESULT: "failure", SECRETS_RESULT: "skipped" }, 1);
  check(
    {
      VERIFICATION_RESULT: "cancelled",
      REVIEW_POLICY_RESULT: undefined,
      REPORT_REVIEW_INPUT_RESULT: "failure",
    },
    1,
  );
});
