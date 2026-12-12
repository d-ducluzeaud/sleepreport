import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { validateFixture, validateFixtureDirectory } from "./validate-fixtures.ts";

const sample = {
  start: "2025-01-10T23:00:00.000Z",
  end: "2025-01-11T00:00:00.000Z",
  stage: "core",
};
const fixture = { kind: "synthetic", samples: [sample] };

test("accepts chronological synthetic samples without identifiers", () => {
  assert.doesNotThrow(() => validateFixture(fixture));
});

test("rejects provenance and schema violations", () => {
  assert.throws(() => validateFixture({ ...fixture, kind: "export" }));
  assert.throws(() => validateFixture({ ...fixture, subject: "identifier" }));
  assert.throws(() => validateFixture({ ...fixture, samples: [{ ...sample, stage: "other" }] }));
});

test("rejects invalid dates, reversed intervals and overlapping samples", () => {
  for (const samples of [
    [{ ...sample, start: "2025-02-30T00:00:00.000Z" }],
    [{ ...sample, end: sample.start }],
    [sample, sample],
  ])
    assert.throws(() => validateFixture({ ...fixture, samples }));
});

test("accepts adjacent intervals and chronological gaps across midnight", () => {
  const next = { start: sample.end, end: "2025-01-11T00:15:00.000Z", stage: "deep" };
  const later = {
    start: "2025-01-11T00:20:00.000Z",
    end: "2025-01-11T01:00:00.000Z",
    stage: "rem",
  };
  assert.doesNotThrow(() => validateFixture({ ...fixture, samples: [sample, next, later] }));
  assert.throws(
    () => validateFixture({ ...fixture, samples: [sample, later, next] }),
    /chronological, non-overlapping/,
  );
});

test("requires a nonempty array of exact sample records with canonical UTC timestamps", () => {
  for (const candidate of [
    null,
    [],
    { kind: "synthetic" },
    { ...fixture, samples: {} },
    { ...fixture, samples: [] },
  ]) {
    assert.throws(() => validateFixture(candidate), /Expected a synthetic fixture/);
  }
  for (const candidate of [
    null,
    [],
    { ...sample, stage: 1 },
    { ...sample, subject: "synthetic-id" },
  ]) {
    assert.throws(
      () => validateFixture({ ...fixture, samples: [candidate] }),
      /Unexpected sample fields or stage/,
    );
  }
  for (const start of [123, "2025-01-10T23:00:00Z", "2025-01-10T23:00:00.000+00:00"]) {
    assert.throws(
      () => validateFixture({ ...fixture, samples: [{ ...sample, start }] }),
      /Expected a UTC timestamp/,
    );
  }
  assert.throws(
    () =>
      validateFixture({ ...fixture, samples: [{ ...sample, start: "2025-99-10T23:00:00.000Z" }] }),
    /Invalid UTC timestamp/,
  );
  assert.throws(
    () =>
      validateFixture({ ...fixture, samples: [{ ...sample, end: "2025-01-10T22:00:00.000Z" }] }),
    /positive duration/,
  );
});

test("counts valid fixture files and rejects other filesystem entries", (context) => {
  const root = mkdtempSync(join(tmpdir(), "sleepreport-fixture-unit-"));
  context.after(() => rmSync(root, { force: true, recursive: true }));
  assert.throws(() => validateFixtureDirectory(root), /No medical fixtures found/);
  for (const name of ["synthetic-a.json", "synthetic-b.json"]) {
    writeFileSync(join(root, name), JSON.stringify(fixture));
  }
  assert.equal(validateFixtureDirectory(root), 2);
  const malformed = join(root, "synthetic-malformed.json");
  writeFileSync(malformed, "{");
  assert.throws(() => validateFixtureDirectory(root), /Invalid medical fixture/);
  rmSync(malformed);

  const unexpected = join(root, "fixture.json");
  writeFileSync(unexpected, JSON.stringify(fixture));
  assert.throws(() => validateFixtureDirectory(root), /Unexpected entry/);
  rmSync(unexpected);

  const subdirectory = join(root, "synthetic-dir.json");
  mkdirSync(subdirectory);
  assert.throws(() => validateFixtureDirectory(root), /Unexpected entry/);
  rmSync(subdirectory, { recursive: true });

  symlinkSync("synthetic-a.json", join(root, "synthetic-link.json"));
  assert.throws(() => validateFixtureDirectory(root), /Unexpected entry/);
});

test("accepts every supported synthetic sleep stage", () => {
  for (const stage of ["awake", "core", "deep", "rem", "unspecified"]) {
    assert.doesNotThrow(() => validateFixture({ ...fixture, samples: [{ ...sample, stage }] }));
  }
});
