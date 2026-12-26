import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isSeq, parseDocument } from "yaml";

const name = "Check synthetic consultation reports";

function consultationStep(source: string): unknown {
  const ci = parseDocument(source);
  assert.deepEqual(ci.errors, []);
  const steps = ci.getIn(["jobs", "verification", "steps"]);
  assert.ok(isSeq(steps));
  const resolved: unknown = steps.toJS(ci);
  assert.ok(Array.isArray(resolved));
  const matches: unknown[] = resolved.filter(
    (item: unknown) =>
      typeof item === "object" && item !== null && "name" in item && item.name === name,
  );
  assert.equal(matches.length, 1, "Expected exactly one consultation PDF step");
  return matches[0];
}

test("Verification requires all consultation PDF suites with isolated, hash-locked wheels", () => {
  const step = consultationStep(readFileSync(".github/workflows/ci.yml", "utf8"));
  assert.deepEqual(step, {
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

for (const [kind, duplicate] of [
  ["step", "*pdf"],
  ["name", "{ name: *title, run: other }"],
]) {
  test(`Verification rejects duplicate consultation checks via a ${kind} alias`, () => {
    const source = `
jobs:
  verification:
    steps:
      - &pdf { name: &title ${name}, run: check }
      - ${duplicate}
`;
    assert.throws(() => consultationStep(source), { actual: 2, expected: 1 });
  });
}

test("Verification allows unrelated aliases before the consultation check", () => {
  const source = `
jobs:
  verification:
    steps:
      - &other { run: setup }
      - *other
      - { name: ${name}, run: check }
`;
  assert.deepEqual(consultationStep(source), { name, run: "check" });
});
