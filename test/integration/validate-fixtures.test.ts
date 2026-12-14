import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const run = (...args: string[]) =>
  spawnSync(process.execPath, ["scripts/validate-fixtures.ts", ...args], {
    encoding: "utf8",
  });

test("importing the validator does not run the CLI", () => {
  const result = spawnSync(process.execPath, ["--input-type=module", "-"], {
    input: 'import "./scripts/validate-fixtures.ts";',
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "");
});

test("validates the committed medical fixtures by default and by explicit path", () => {
  const explicit = run("fixtures/medical");
  assert.equal(explicit.status, 0, explicit.stderr);
  assert.match(explicit.stdout, /Validated \d+ synthetic medical fixture/);

  const implicit = run();
  assert.equal(implicit.status, 0, implicit.stderr);
  assert.equal(implicit.stdout, explicit.stdout);
});

test("fails CI for an empty fixture directory or unexpected content without printing it", () => {
  const directory = mkdtempSync(join(tmpdir(), "sleepreport-fixtures-"));
  try {
    assert.equal(run(directory).status, 1);
    writeFileSync(join(directory, "synthetic-invalid.json"), '{"patient":"do-not-print-this"}');
    const invalid = run(directory);
    assert.equal(invalid.status, 1);
    assert.doesNotMatch(invalid.stderr, /do-not-print-this/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
