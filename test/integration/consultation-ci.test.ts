import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isMap, isSeq, parseDocument } from "yaml";

test("Verification requires all consultation PDF suites with isolated, hash-locked wheels", () => {
  const ci = parseDocument(readFileSync(".github/workflows/ci.yml", "utf8"));
  assert.deepEqual(ci.errors, []);
  const steps = ci.getIn(["jobs", "verification", "steps"]);
  assert.ok(isSeq(steps));
  const name = "Check synthetic consultation reports";
  const matches = steps.items.filter((item) => isMap(item) && item.get("name") === name);
  assert.equal(matches.length, 1);
  const [step] = matches;
  assert.ok(isMap(step));
  assert.deepEqual(step.toJSON(), {
    name,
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
