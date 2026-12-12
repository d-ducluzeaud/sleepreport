import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const run = (directory: string) =>
  spawnSync(process.execPath, ["scripts/validate-fixtures.ts", directory], {
    encoding: "utf8",
  });

test("validates the committed medical fixtures via the CI entry point", () => {
  const result = run("fixtures/medical");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Validated \d+ synthetic medical fixture/);
});

test("fails CI for an empty fixture directory or unexpected content without printing it", () => {
  const directory = mkdtempSync(join(tmpdir(), "sleepreport-fixtures-"));
  try {
    assert.equal(run(directory).status, 1);
    writeFileSync(
      join(directory, "synthetic-invalid.json"),
      '{"patient":"do-not-print-this"}',
    );
    const invalid = run(directory);
    assert.equal(invalid.status, 1);
    assert.doesNotMatch(invalid.stderr, /do-not-print-this/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
