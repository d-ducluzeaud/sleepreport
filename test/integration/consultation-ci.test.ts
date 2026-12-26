import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isMap, parseDocument } from "yaml";

test("Verification requires all consultation PDF suites with isolated, hash-locked wheels", () => {
  const ci = parseDocument(readFileSync(".github/workflows/ci.yml", "utf8"));
  assert.deepEqual(ci.errors, []);
  const step = ci.getIn(["jobs", "verification", "steps", 5]);
  assert.ok(isMap(step));
  assert.deepEqual(step.toJSON(), {
    name: "Check synthetic consultation reports",
    "working-directory": "docs/product/consultation",
    run: [
      "set -euo pipefail",
      'venv="$(mktemp -d)"',
      '/usr/bin/python3 -I -m venv "$venv"',
      '"$venv/bin/python" -I -m pip --isolated install --require-hashes --only-binary=:all: --no-deps -r requirements-ci.txt',
      '"$venv/bin/python" -I -m pip --isolated check',
      '"$venv/bin/python" -B -m unittest -v check test_periods test_accessibility',
      "",
    ].join("\n"),
  });
});
