import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseDocument, type Document } from "yaml";

function compilerVersion(manifest: unknown) {
  assert.ok(manifest && typeof manifest === "object" && "devDependencies" in manifest);
  const dependencies = manifest.devDependencies;
  assert.ok(dependencies && typeof dependencies === "object" && "typescript" in dependencies);
  assert.ok(typeof dependencies.typescript === "string");
  return dependencies.typescript;
}

test("the private advisory compiler is locked independently of the primary compiler", () => {
  const root: unknown = JSON.parse(readFileSync("package.json", "utf8"));
  assert.match(compilerVersion(root), /^6\.\d+\.\d+$/u);
  const manifest: unknown = JSON.parse(readFileSync(".github/typescript7/package.json", "utf8"));
  const version = compilerVersion(manifest);
  assert.match(version, /^7\.\d+\.\d+$/u);
  assert.deepEqual(manifest, {
    name: "isolated-compiler-check",
    version: "0.0.0",
    private: true,
    devDependencies: { typescript: version },
  });
  const lock: unknown = JSON.parse(readFileSync(".github/typescript7/package-lock.json", "utf8"));
  assert.partialDeepStrictEqual(lock, {
    packages: {
      "": { devDependencies: { typescript: version } },
      "node_modules/typescript": {
        version,
        resolved: `https://registry.npmjs.org/typescript/-/typescript-${version}.tgz`,
        optionalDependencies: { "@typescript/typescript-linux-x64": version },
      },
      "node_modules/@typescript/typescript-linux-x64": {
        version,
        resolved: `https://registry.npmjs.org/@typescript/typescript-linux-x64/-/typescript-linux-x64-${version}.tgz`,
      },
    },
  });
});

test("the primary dependency-cruiser discovers TypeScript during directory scans", () => {
  const source = "scripts/check-architecture.ts";
  const graph = execFileSync(
    "node_modules/.bin/depcruise",
    ["--config", ".dependency-cruiser.mjs", "--output-type", "json", "scripts"],
    { encoding: "utf8", timeout: 60_000 },
  );
  const report: unknown = JSON.parse(graph);
  assert.partialDeepStrictEqual(report, { modules: [{ source }] });
});

function workflow() {
  const document = parseDocument(readFileSync(".github/workflows/typescript7.yml", "utf8"));
  assert.deepEqual(document.errors, []);
  return document;
}

function assertAdvisory(document: Document) {
  const path = ["jobs", "typecheck", "steps"];
  const checkout = document.getIn([...path, 0, "uses"]);
  const setup = document.getIn([...path, 1, "uses"]);
  assert.ok(typeof checkout === "string" && typeof setup === "string");
  assert.match(checkout, /^actions\/checkout@[0-9a-f]{40}$/u);
  assert.match(setup, /^actions\/setup-node@[0-9a-f]{40}$/u);
  const tsc = "./.github/typescript7/node_modules/.bin/tsc";
  const actual: unknown = document.toJS();
  assert.deepEqual(actual, {
    name: "TypeScript 7",
    on: { pull_request: { branches: ["main"] }, push: { branches: ["main"] } },
    permissions: { contents: "read" },
    concurrency: {
      group: "typescript7-${{ github.event.pull_request.number || github.ref }}",
      "cancel-in-progress": true,
    },
    jobs: {
      typecheck: {
        name: "TypeScript 7 (advisory)",
        "runs-on": "ubuntu-24.04",
        "timeout-minutes": 10,
        steps: [
          { uses: checkout, with: { "persist-credentials": false } },
          {
            uses: setup,
            with: { "node-version-file": ".node-version", "package-manager-cache": false },
          },
          { run: "npm ci --ignore-scripts --no-audit" },
          { run: "npm ci --prefix .github/typescript7 --ignore-scripts --no-audit" },
          { run: tsc + " --noEmit -p tsconfig.harness.json" },
          { run: tsc + " --noEmit -p tsconfig.json" },
        ],
      },
    },
  });
}

test("the advisory checks both projects with the isolated compiler on an unprivileged Linux runner", () => {
  assertAdvisory(workflow());
});

test("the advisory rejects privilege changes, floating actions, unsafe installs and compiler fallbacks", () => {
  const steps = ["jobs", "typecheck", "steps"];
  for (const [path, value] of [
    [["on", "pull_request_target"], {}],
    [["permissions", "contents"], "write"],
    [[...steps, 0, "with", "persist-credentials"], true],
    [[...steps, 1, "uses"], "actions/setup-node@v6"],
    [[...steps, 3, "run"], "npm ci --prefix .github/typescript7"],
    [[...steps, 4, "run"], "tsc --noEmit -p tsconfig.harness.json"],
    [[...steps, 5, "run"], "./.github/typescript7/node_modules/.bin/tsc -p tsconfig.json"],
  ] as const) {
    const changed = workflow();
    changed.setIn(path, value);
    assert.throws(() => assertAdvisory(changed), assert.AssertionError, path.join("."));
  }
});
