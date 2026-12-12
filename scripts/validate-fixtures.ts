import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const stages = new Set(["awake", "core", "deep", "rem", "unspecified"]);
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function hasFields(
  value: unknown,
  fields: string[],
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === fields.length &&
    fields.every((field) => Object.hasOwn(value, field))
  );
}

function parseTimestamp(value: unknown): number {
  if (typeof value !== "string" || !timestamp.test(value))
    throw new Error("Expected a UTC timestamp");
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString() !== value) {
    throw new Error("Invalid UTC timestamp");
  }
  return parsed;
}

export function validateFixture(value: unknown): void {
  if (
    !hasFields(value, ["kind", "samples"]) ||
    value.kind !== "synthetic" ||
    !Array.isArray(value.samples) ||
    value.samples.length === 0
  ) {
    throw new Error("Expected a synthetic fixture with one or more samples");
  }
  let previousEnd = -Infinity;
  for (const sample of value.samples as unknown[]) {
    if (
      !hasFields(sample, ["start", "end", "stage"]) ||
      typeof sample.stage !== "string" ||
      !stages.has(sample.stage)
    ) {
      throw new Error("Unexpected sample fields or stage");
    }
    const start = parseTimestamp(sample.start);
    const end = parseTimestamp(sample.end);
    if (end <= start || start < previousEnd) {
      throw new Error(
        "Samples must be chronological, non-overlapping intervals of positive duration",
      );
    }
    previousEnd = end;
  }
}

export function validateFixtureDirectory(directory: string): number {
  const fixtures = readdirSync(directory, { withFileTypes: true });
  if (fixtures.length === 0) throw new Error("No medical fixtures found");
  for (const fixture of fixtures) {
    if (
      !fixture.isFile() ||
      !/^synthetic-[a-z0-9-]+\.json$/.test(fixture.name)
    ) {
      throw new Error("Unexpected entry in the medical fixture directory");
    }
    try {
      validateFixture(
        JSON.parse(readFileSync(join(directory, fixture.name), "utf8")),
      );
    } catch {
      throw new Error(
        "Invalid medical fixture. Inspect locally without sharing fixture contents.",
      );
    }
  }
  return fixtures.length;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  console.log(
    `Validated ${validateFixtureDirectory(process.argv[2] ?? "fixtures/medical")} synthetic medical fixture(s).`,
  );
}
