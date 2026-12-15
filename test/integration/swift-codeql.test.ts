import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseDocument, type Document } from "yaml";

function config() {
  const path = new URL("../../.github/workflows/codeql-swift.yml", import.meta.url);
  const document = parseDocument(readFileSync(path, "utf8"));
  assert.deepEqual(document.errors, []);
  return document;
}

function guardScript(workflow: Document) {
  const script = workflow.getIn(["jobs", "preflight", "steps", 0, "run"]);
  assert.ok(typeof script === "string");
  return script;
}

test("Swift analysis admits only the protected main workflow at the triggering commit", () => {
  const guard = guardScript(config());
  const sha = "a".repeat(40);
  const baseline = {
    GITHUB_EVENT_NAME: "workflow_dispatch",
    GITHUB_REPOSITORY: "d-ducluzeaud/sleepreport",
    GITHUB_REF: "refs/heads/main",
    GITHUB_REF_PROTECTED: "true",
    GITHUB_WORKFLOW_REF:
      "d-ducluzeaud/sleepreport/.github/workflows/codeql-swift.yml@refs/heads/main",
    GITHUB_SHA: sha,
    GITHUB_WORKFLOW_SHA: sha,
  };

  for (const [changes, status] of [
    [{}, 0],
    [{ GITHUB_EVENT_NAME: "schedule" }, 0],
    [{ GITHUB_EVENT_NAME: "pull_request_target" }, 1],
    [{ GITHUB_REPOSITORY: "fork/sleepreport" }, 1],
    [{ GITHUB_REF: "refs/heads/MAIN" }, 1],
    [{ GITHUB_REF: "refs/heads/codex/other" }, 1],
    [{ GITHUB_REF: "refs/tags/main" }, 1],
    [{ GITHUB_REF_PROTECTED: "false" }, 1],
    [
      {
        GITHUB_WORKFLOW_REF: "d-ducluzeaud/sleepreport/.github/workflows/other.yml@refs/heads/main",
      },
      1,
    ],
    [{ GITHUB_WORKFLOW_SHA: "b".repeat(40) }, 1],
    [{ GITHUB_SHA: "", GITHUB_WORKFLOW_SHA: "" }, 1],
  ] as const) {
    const result = spawnSync("bash", ["-e", "-o", "pipefail", "-c", guard], {
      env: { ...baseline, ...changes },
      encoding: "utf8",
    });
    assert.equal(result.error, undefined);
    assert.equal(result.status, status, JSON.stringify(changes));
  }
});

function assertSwiftWorkflow(workflow: Document) {
  const guard = { name: "Require exact protected main", shell: "bash", run: guardScript(workflow) };
  const steps = ["jobs", "analyze", "steps"];
  const checkout = workflow.getIn([...steps, 1, "uses"]);
  const init = workflow.getIn([...steps, 2, "uses"]);
  assert.ok(typeof checkout === "string" && typeof init === "string");
  assert.match(checkout, /^actions\/checkout@[0-9a-f]{40}$/u);
  assert.match(init, /^github\/codeql-action\/init@[0-9a-f]{40}$/u);

  // Resolve aliases to verify the same mandatory guard runs before the sole checkout.
  const actual: unknown = workflow.toJS();
  assert.deepEqual(actual, {
    name: "CodeQL Swift",
    on: { workflow_dispatch: null, schedule: [{ cron: "23 5 * * 3" }] },
    permissions: {},
    jobs: {
      preflight: { "runs-on": "ubuntu-24.04", "timeout-minutes": 2, steps: [guard] },
      analyze: {
        name: "CodeQL (Swift, advisory)",
        needs: "preflight",
        "runs-on": "macos-26-intel",
        "timeout-minutes": 15,
        concurrency: "codeql-swift-main",
        permissions: { contents: "read", "security-events": "write" },
        steps: [
          guard,
          { uses: checkout, with: { ref: "${{ github.sha }}", "persist-credentials": false } },
          {
            uses: init,
            with: { languages: "swift", "build-mode": "manual", queries: "security-extended" },
          },
          {
            name: "Compile the Vision helper only",
            shell: "bash",
            run: 'xcrun swiftc -c scripts/ios-simulator-heading.swift -o "$RUNNER_TEMP/heading.o"',
          },
          {
            uses: init.replace("/init@", "/analyze@"),
            with: { category: "/language:swift" },
          },
        ],
      },
    },
  });
}

test("Swift CodeQL requires preflight and compiles only the helper without running it", () => {
  assertSwiftWorkflow(config());
});

test("Swift CodeQL rejects bypasses, mutable actions, extra privileges and execution", () => {
  const job = ["jobs", "analyze"];
  const steps = [...job, "steps"];
  for (const [path, value] of [
    [["on", "pull_request"], {}],
    [["on", "push"], {}],
    [["jobs", "preflight", "continue-on-error"], true],
    [[...job, "if"], "always()"],
    [[...job, "permissions", "contents"], "write"],
    [["env", "TOKEN"], "${{ secrets.TOKEN }}"],
    [[...steps, 0], { run: "true" }],
    [[...steps, 1, "with", "ref"], "main"],
    [[...steps, 1, "with", "persist-credentials"], true],
    [[...steps, 2, "uses"], "github/codeql-action/init@v4"],
    [[...steps, 3, "run"], "swift scripts/ios-simulator-heading.swift"],
    [[...steps, 4, "with", "category"], "/language:actions"],
    [[...steps, 5], { run: "npm ci" }],
  ] as const) {
    const changed = config();
    changed.setIn(path, value);
    assert.throws(() => assertSwiftWorkflow(changed), assert.AssertionError, path.join("."));
  }
});
