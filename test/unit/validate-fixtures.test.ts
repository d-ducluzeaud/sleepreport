import assert from "node:assert/strict";
import { test } from "node:test";
import { validateFixture } from "../../scripts/validate-fixtures.ts";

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
  assert.throws(() =>
    validateFixture({ ...fixture, samples: [{ ...sample, stage: "other" }] }),
  );
});

test("rejects invalid dates, reversed intervals and overlapping samples", () => {
  for (const samples of [
    [{ ...sample, start: "2025-02-30T00:00:00.000Z" }],
    [{ ...sample, end: sample.start }],
    [sample, sample],
  ])
    assert.throws(() => validateFixture({ ...fixture, samples }));
});
