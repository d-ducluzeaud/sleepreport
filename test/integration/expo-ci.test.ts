import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isMap, parseDocument, type Document } from "yaml";

function workflow(name: string) {
  const document = parseDocument(readFileSync(`.github/workflows/${name}.yml`, "utf8"));
  assert.deepEqual(document.errors, []);
  return document;
}

test("Verification requires offline SDK validation and all exports on PRs and main", () => {
  const manifest: unknown = JSON.parse(readFileSync("package.json", "utf8"));
  assert.partialDeepStrictEqual(manifest, {
    scripts: {
      "verify:expo":
        "export CI=1 EXPO_OFFLINE=1 EXPO_NO_TELEMETRY=1 && expo install --check && npm run expo:export",
      "expo:export": "expo export --platform all",
      "expo:doctor": "expo-doctor",
    },
  });
  const ci = workflow("ci");
  const verification = ["jobs", "verification"];
  const events = ci.get("on");
  const check = ci.getIn([...verification, "steps", 4]);
  assert.ok(isMap(events) && isMap(check));
  assert.deepEqual(events.toJSON(), {
    pull_request: { branches: ["main"] },
    push: { branches: ["main"] },
  });
  assert.equal(ci.hasIn([...verification, "if"]), false);
  assert.equal(ci.hasIn([...verification, "continue-on-error"]), false);
  assert.deepEqual(check.toJSON(), {
    name: "Check SDK compatibility and export all platforms offline",
    run: "npm run verify:expo",
  });
  assert.doesNotMatch(ci.toString(), /expo[-:]doctor/u);
});

function assertDoctor(document: Document) {
  const steps = ["jobs", "doctor", "steps"];
  const checkout = document.getIn([...steps, 1, "uses"]);
  const setup = document.getIn([...steps, 2, "uses"]);
  const guard = document.getIn([...steps, 0, "run"]);
  assert.ok(typeof checkout === "string" && typeof setup === "string");
  assert.match(checkout, /^actions\/checkout@[0-9a-f]{40}$/u);
  assert.match(setup, /^actions\/setup-node@[0-9a-f]{40}$/u);
  assert.ok(typeof guard === "string");
  const actual: unknown = document.toJS();
  assert.deepEqual(actual, {
    name: "Expo Doctor",
    on: { workflow_dispatch: null, schedule: [{ cron: "17 6 * * *" }] },
    permissions: { contents: "read" },
    jobs: {
      doctor: {
        name: "Expo Doctor (online)",
        "runs-on": "ubuntu-24.04",
        "timeout-minutes": 10,
        steps: [
          { name: "Require exact protected main", shell: "bash", run: guard },
          { uses: checkout, with: { ref: "${{ github.sha }}", "persist-credentials": false } },
          {
            uses: setup,
            with: { "node-version-file": ".node-version", "package-manager-cache": false },
          },
          { run: "npm ci --ignore-scripts --no-audit" },
          { run: "npm run expo:doctor", env: { EXPO_NO_TELEMETRY: "1" } },
        ],
      },
    },
  });
  return guard;
}

test("the daily and manual online Doctor requires protected main before checkout", () => {
  const guard = assertDoctor(workflow("expo-doctor"));
  for (const [ref, protectedRef, status] of [
    ["refs/heads/main", "true", 0],
    ["refs/heads/main", "false", 1],
    ["refs/heads/MAIN", "true", 1],
    ["refs/heads/codex/other", "true", 1],
    ["refs/tags/main", "true", 1],
  ] as const) {
    const result = spawnSync("bash", ["-e", "-c", guard], {
      env: { GITHUB_REF: ref, GITHUB_REF_PROTECTED: protectedRef },
    });
    assert.equal(result.error, undefined);
    assert.equal(result.status, status, ref);
  }
});

test("Doctor rejects offline mode, hidden failures, PR triggers and unsafe installation", () => {
  const job = ["jobs", "doctor"];
  const steps = [...job, "steps"];
  for (const [path, value] of [
    [["on", "pull_request"], {}],
    [["on", "push"], {}],
    [["permissions", "contents"], "write"],
    [["env", "EXPO_OFFLINE"], "1"],
    [[...job, "continue-on-error"], true],
    [[...steps, 1, "with", "persist-credentials"], true],
    [[...steps, 2, "uses"], "actions/setup-node@v7"],
    [[...steps, 2, "with", "package-manager-cache"], true],
    [[...steps, 3, "run"], "npm ci"],
    [[...steps, 4, "run"], "npm run expo:doctor || true"],
    [[...steps, 4, "continue-on-error"], true],
  ] as const) {
    const changed = workflow("expo-doctor");
    changed.setIn(path, value);
    assert.throws(() => assertDoctor(changed), assert.AssertionError, path.join("."));
  }
});
