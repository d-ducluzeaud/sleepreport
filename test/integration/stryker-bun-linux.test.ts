import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseDocument } from "yaml";

function workflow() {
  const doc = parseDocument(readFileSync(".github/workflows/stryker-bun-linux.yml", "utf8"));
  assert.deepEqual(doc.errors, []);
  return doc;
}

test("only owner pilot PRs get two parallel read-only jobs on their exact head", () => {
  const doc = workflow();
  const parsed: unknown = doc.toJS();
  assert.ok(
    parsed &&
      typeof parsed === "object" &&
      "on" in parsed &&
      "permissions" in parsed &&
      "jobs" in parsed,
  );
  assert.deepEqual(parsed.on, {
    pull_request: {
      branches: ["main"],
      types: ["opened", "synchronize", "reopened"],
      paths: [
        ".github/workflows/stryker-bun-linux.yml",
        "benchmarks/stryker-bun/**",
        "test/integration/stryker-bun-linux.test.ts",
      ],
    },
  });
  assert.deepEqual(parsed.permissions, {});
  const { jobs } = parsed;
  assert.ok(
    jobs && typeof jobs === "object" && "harness" in jobs && "report" in jobs && "summary" in jobs,
  );
  assert.deepEqual(Object.keys(jobs), ["harness", "report", "summary"]);
  const checkout = doc.getIn(["jobs", "harness", "steps", 0, "uses"]);
  const setup = doc.getIn(["jobs", "harness", "steps", 2, "uses"]);
  assert.ok(typeof checkout === "string" && typeof setup === "string");
  assert.match(checkout, /^actions\/checkout@[a-f0-9]{40}$/u);
  assert.match(setup, /^actions\/setup-node@[a-f0-9]{40}$/u);
  for (const [job, group] of [
    [jobs.harness, "harness"],
    [jobs.report, "report-review-input"],
  ] as const) {
    assert.deepEqual(job, {
      name: "Bun pilot (" + group + ")",
      if: "github.repository == 'd-ducluzeaud/sleepreport' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.user.login == github.repository_owner && github.head_ref == 'codex/stryker-bun-linux'",
      "runs-on": "ubuntu-24.04",
      "timeout-minutes": 30,
      permissions: { contents: "read" },
      env: { PILOT_GROUP: group },
      outputs: {
        node_ms: "${{ steps.measure.outputs.node_ms }}",
        bun_ms: "${{ steps.measure.outputs.bun_ms }}",
        attempt: "${{ github.run_attempt }}",
      },
      steps: [
        {
          uses: checkout,
          with: { ref: "${{ github.event.pull_request.head.sha }}", "persist-credentials": false },
        },
        { run: 'echo "NODE_START=$(date +%s%3N)" >> "$GITHUB_ENV"' },
        {
          uses: setup,
          with: { "node-version-file": ".node-version", "package-manager-cache": false },
        },
        { id: "measure", run: "bash benchmarks/stryker-bun/measure-linux.sh" },
      ],
    });
  }
  const script = doc.getIn(["jobs", "summary", "steps", 0, "run"]);
  assert.deepEqual(jobs.summary, {
    name: "Bun pilot (parallel time)",
    needs: ["harness", "report"],
    permissions: {},
    "runs-on": "ubuntu-24.04",
    "timeout-minutes": 2,
    steps: [
      {
        name: "Compare both groups from the same attempt",
        shell: "bash",
        run: script,
        env: {
          HARNESS_ATTEMPT: "${{ needs.harness.outputs.attempt }}",
          REPORT_ATTEMPT: "${{ needs.report.outputs.attempt }}",
          NODE_HARNESS: "${{ needs.harness.outputs.node_ms }}",
          NODE_REPORT: "${{ needs.report.outputs.node_ms }}",
          BUN_HARNESS: "${{ needs.harness.outputs.bun_ms }}",
          BUN_REPORT: "${{ needs.report.outputs.bun_ms }}",
        },
      },
    ],
  });
});

test("parallel time uses the slower group and rejects missing or mixed attempts", () => {
  const script = workflow().getIn(["jobs", "summary", "steps", 0, "run"]);
  assert.ok(typeof script === "string");
  const run = (overrides: Record<string, string>) => {
    return spawnSync("bash", ["-euo", "pipefail", "-c", script], {
      encoding: "utf8",
      env: {
        GITHUB_STEP_SUMMARY: "/dev/null",
        GITHUB_RUN_ATTEMPT: "2",
        HARNESS_ATTEMPT: "2",
        REPORT_ATTEMPT: "2",
        NODE_HARNESS: "100",
        NODE_REPORT: "90",
        BUN_HARNESS: "65",
        BUN_REPORT: "80",
        ...overrides,
      },
    });
  };
  const result = run({});
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Node 100 ms.*Bun 80 ms/u);
  for (const invalid of ["", "0", "-1", "1+1", "08", "1.5", "123456789012345678901"])
    assert.notEqual(run({ NODE_HARNESS: invalid }).status, 0);
  assert.notEqual(run({ REPORT_ATTEMPT: "1" }).status, 0);
  assert.notEqual(run({ BUN_REPORT: "" }).status, 0);
});

test("the pilot stops at each failed setup step and reads the checksum before extraction", () => {
  const script = readFileSync("benchmarks/stryker-bun/measure-linux.sh", "utf8");
  for (const failed of ["npm", "curl", "sha256sum", "unzip", "bun"]) {
    const stub = `
date(){ echo 123456789; }
uname(){ echo x86_64; }
mktemp(){ echo /tmp; }
npm(){ echo npm; }
curl(){ echo curl; }
# Drain the pipe even on rejection so echo cannot fail with SIGPIPE.
sha256sum(){ cat; }
unzip(){ echo unzip; }
bun(){ echo 1.5.0; }
node(){ echo executed; }
${failed}(){ ${failed === "sha256sum" ? "cat; " : ""}echo rejected >&2; return 43; }
`;
    const run = spawnSync("bash", ["-c", stub + script], {
      encoding: "utf8",
      env: { NODE_START: "123456700", PILOT_GROUP: "harness", PATH: "/usr/bin:/bin" },
    });
    assert.equal(run.status, failed === "bun" ? 1 : 43, failed);
    if (["sha256sum", "unzip", "bun"].includes(failed)) {
      assert.match(run.stdout, /^[a-f0-9]{64}  \/tmp\/bun\.zip$/mu, failed);
    }
    assert.match(run.stderr, /rejected/u);
    assert.doesNotMatch(run.stdout, /executed/u);
    if (failed === "sha256sum") assert.doesNotMatch(run.stdout, /unzip/u);
  }
});
