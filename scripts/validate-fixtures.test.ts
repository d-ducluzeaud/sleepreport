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

test("accepts February 29 only in a leap year", () => {
  const overnight = (year: number) => ({
    ...sample,
    start: `${year}-02-28T23:00:00.000Z`,
    end: `${year}-02-29T00:00:00.000Z`,
  });
  assert.doesNotThrow(() => validateFixture({ ...fixture, samples: [overnight(2024)] }));
  assert.throws(
    () => validateFixture({ ...fixture, samples: [overnight(2025)] }),
    /Invalid UTC timestamp/,
  );
});

test("rejects zero duration, reversed intervals and overlapping samples", () => {
  for (const samples of [
    [{ ...sample, end: sample.start }],
    [{ ...sample, end: "2025-01-10T22:00:00.000Z" }],
    [sample, sample],
  ]) {
    assert.throws(() => validateFixture({ ...fixture, samples }), /positive duration/);
  }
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

test("requires a nonempty array of exact sample records", () => {
  for (const candidate of [
    undefined,
    null,
    [],
    { kind: "synthetic" },
    { kind: "synthetic", records: [sample] },
    { ...fixture, samples: {} },
    { ...fixture, samples: [] },
  ]) {
    assert.throws(() => validateFixture(candidate), /Expected a synthetic fixture/);
  }
  for (const candidate of [
    null,
    [],
    { ...sample, stage: 1 },
    { ...sample, stage: [sample.stage] },
    { from: sample.start, end: sample.end, stage: sample.stage },
    { ...sample, subject: "synthetic-id" },
  ]) {
    assert.throws(
      () => validateFixture({ ...fixture, samples: [candidate] }),
      /Unexpected sample fields or stage/,
    );
  }
});

test("requires the entire timestamp to be a canonical UTC string", () => {
  for (const start of [
    123,
    [sample.start],
    ` ${sample.start}`,
    `${sample.start} `,
    "2025-01-10T23:00:00Z",
    "2025-01-10T23:00:00.000+00:00",
  ]) {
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

  for (const name of ["fixture.json", "copy-synthetic-a.json", "synthetic-a.json.bak"]) {
    const unexpected = join(root, name);
    writeFileSync(unexpected, JSON.stringify(fixture));
    assert.throws(() => validateFixtureDirectory(root), /Unexpected entry/);
    rmSync(unexpected);
  }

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
