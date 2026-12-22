import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseDocument, type Document } from "yaml";

function config(path: string) {
  const document = parseDocument(
    readFileSync(new URL("../../.github/" + path, import.meta.url), "utf8"),
  );
  assert.deepEqual(document.errors, []);
  return document;
}

function assertCodeQL(workflow: Document) {
  const steps = ["jobs", "analyze", "steps"];
  const checkout = workflow.getIn([...steps, 0, "uses"]);
  const init = workflow.getIn([...steps, 1, "uses"]);
  assert.ok(typeof checkout === "string" && typeof init === "string");
  assert.match(checkout, /^actions\/checkout@[0-9a-f]{40}$/u);
  assert.match(init, /^github\/codeql-action\/init@[0-9a-f]{40}$/u);

  // Allow reviewed SHA updates while excluding extra steps, overrides and inherited permissions.
  const actual: unknown = workflow.toJS();
  assert.deepEqual(actual, {
    name: "CodeQL",
    on: {
      pull_request: { branches: ["main"] },
      push: { branches: ["main"] },
      schedule: [{ cron: "37 4 * * 3" }],
    },
    permissions: {},
    concurrency: {
      group:
        "codeql-${{ github.event_name }}-${{ github.event.pull_request.number || github.run_id }}",
      "cancel-in-progress": "${{ github.event_name == 'pull_request' }}",
    },
    jobs: {
      analyze: {
        name: "CodeQL (${{ matrix.language }})",
        "runs-on": "ubuntu-24.04",
        "timeout-minutes": 20,
        permissions: { contents: "read", "security-events": "write" },
        strategy: {
          "fail-fast": false,
          matrix: { language: ["javascript-typescript", "actions"] },
        },
        steps: [
          { uses: checkout, with: { "persist-credentials": false } },
          {
            uses: init,
            with: {
              languages: "${{ matrix.language }}",
              "build-mode": "none",
              queries: "security-extended",
            },
          },
          {
            uses: init.replace("/init@", "/analyze@"),
            with: { category: "/language:${{ matrix.language }}" },
          },
        ],
      },
    },
  });
}

test("CodeQL scans both languages independently with pinned actions and no application build", () => {
  assertCodeQL(config("workflows/codeql.yml"));
});

test("CodeQL rejects privileged triggers, token leaks, mutable actions and extra commands", () => {
  const job = ["jobs", "analyze"];
  const steps = [...job, "steps"];
  for (const [path, value] of [
    [["on", "pull_request_target"], {}],
    [[...job, "permissions", "contents"], "write"],
    [["env", "TOKEN"], "${{ secrets.TOKEN }}"],
    [[...steps, 0, "with", "persist-credentials"], true],
    [[...steps, 1, "uses"], "github/codeql-action/init@v4"],
    [[...steps, 2, "with", "category"], "shared"],
    [[...steps, 3], { run: "npm ci" }],
  ] as const) {
    const changed = config("workflows/codeql.yml");
    changed.setIn(path, value);
    assert.throws(() => assertCodeQL(changed), assert.AssertionError, path.join("."));
  }
});

function assertDependabot(document: Document) {
  const major = ["version-update:semver-major"];
  const minorAndMajor = [...major, "version-update:semver-minor"];
  const expo = ["expo", "expo-*", "@expo/*", "jest-expo"];
  const manual = ["expo-doctor", "react", "react-dom", "react-native*", "@react-native/*"];
  const actual: unknown = document.toJS();
  assert.deepEqual(actual, {
    version: 2,
    updates: [
      {
        "package-ecosystem": "npm",
        directories: ["/", "/benchmarks/test-runners"],
        schedule: { interval: "daily" },
        "open-pull-requests-limit": 5,
        "versioning-strategy": "increase",
        groups: {
          "expo-sdk": {
            "applies-to": "version-updates",
            patterns: expo,
            "exclude-patterns": ["expo-doctor"],
            "update-types": ["patch"],
          },
          "development-tools": {
            "applies-to": "version-updates",
            "dependency-type": "development",
            patterns: ["dependency-cruiser", "knip", "oxfmt", "oxlint"],
            "update-types": ["patch"],
          },
        },
        ignore: [
          ...[
            "typescript",
            "@types/node",
            "@types/react",
            "@testing-library/react-native",
            "test-renderer",
          ].map((name) => ({ "dependency-name": name, "update-types": major })),
          ...expo.map((name) => ({ "dependency-name": name, "update-types": minorAndMajor })),
          ...manual.map((name) => ({
            "dependency-name": name,
            "update-types": [...minorAndMajor, "version-update:semver-patch"],
          })),
        ],
      },
      {
        "package-ecosystem": "github-actions",
        directory: "/",
        schedule: { interval: "daily" },
        "open-pull-requests-limit": 2,
      },
    ],
  });
}

test("Dependabot checks both npm manifests and GitHub Actions on weekdays", () => {
  assertDependabot(config("dependabot.yml"));
});

test("Dependabot rejects missing benchmark coverage, weekly checks and changed PR limits", () => {
  for (const [path, value] of [
    [[0, "directories"], ["/"]],
    [[0, "schedule", "interval"], "weekly"],
    [[1, "schedule", "interval"], "weekly"],
    [[0, "open-pull-requests-limit"], 3],
    [[1, "open-pull-requests-limit"], 3],
  ] as const) {
    const changed = config("dependabot.yml");
    changed.setIn(["updates", ...path], value);
    assert.throws(() => assertDependabot(changed), assert.AssertionError, path.join("."));
  }
});

test("Dependabot rejects broader exclusions, grouped security fixes and widened pins", () => {
  for (const [path, value] of [
    [["ignore", 0], { "dependency-name": "*" }],
    [["groups", "development-tools", "applies-to"], "security-updates"],
    [["groups", "expo-sdk", "applies-to"], "security-updates"],
    [["groups", "expo-sdk", "dependency-type"], "production"],
    [
      ["groups", "expo-sdk", "update-types"],
      ["minor", "patch"],
    ],
    [["groups", "expo-sdk", "exclude-patterns"], []],
    [["ignore", 5, "update-types"], ["version-update:semver-major"]],
    [
      ["ignore", 9, "update-types"],
      ["version-update:semver-major", "version-update:semver-minor"],
    ],
    [["versioning-strategy"], "widen"],
    [["directory"], "/.github"],
  ] as const) {
    const changed = config("dependabot.yml");
    changed.setIn(["updates", 0, ...path], value);
    assert.throws(() => assertDependabot(changed), assert.AssertionError, path.join("."));
  }
});
