import assert from "node:assert/strict";
import { test } from "node:test";
import { validate, mutate } from "./benchmark.mjs";

const names = ["midnight", "interval"];
const results = names.map((name) => ({ name, outcome: "passed" }));
const probe = { results, first: 12, last: 18, rssBytes: 123 };
const processResult = { status: 0, signal: null };

test("accepts only a complete successful baseline, with comparable timestamps", () => {
  assert.equal(validate(names, probe, processResult, false, 10, 20), "passed");
  for (const invalid of [
    { results: results.slice(1) },
    { results: [results[0], results[0]] },
    { results: [...results, results[0]] },
    { results: [results[0], { name: "different", outcome: "passed" }] },
    { results: [results[0], { name: "interval", outcome: "skipped" }] },
    { first: 9 },
    { last: 11 },
    { last: 21 },
    { rssBytes: 0 },
  ])
    assert.throws(() => validate(names, { ...probe, ...invalid }, processResult, false, 10, 20));
  assert.throws(() => validate(names, probe, { status: 1 }, false, 10, 20));
});

test("only an assertion failure with the expected exit code kills a mutant", () => {
  const failed = { ...probe, results: [results[0], { name: "interval", outcome: "assertion" }] };
  const rejected = { ...processResult, status: 1 };
  assert.equal(validate(names, failed, rejected, true, 10, 20), "killed");
  assert.equal(validate(names, probe, processResult, true, 10, 20), "survived");
  assert.throws(() => validate(names, failed, rejected, false, 10, 20));
  assert.throws(() => validate(names, failed, processResult, true, 10, 20));
  assert.throws(() => validate(names, probe, rejected, true, 10, 20));
  assert.throws(() => validate(names, failed, { ...rejected, signal: "SIGTERM" }, true, 10, 20));
  assert.throws(() => validate(names, failed, { ...rejected, error: new Error() }, true, 10, 20));
  assert.throws(() =>
    validate(
      names,
      { ...failed, results: [{ name: "midnight", outcome: "error" }, failed.results[1]] },
      rejected,
      true,
      10,
      20,
    ),
  );
});

test("mutations must match exactly one target", () => {
  assert.equal(mutate("a < b", "<", "<="), "a <= b");
  assert.throws(() => mutate("a > b", "<", "<="));
  assert.throws(() => mutate("a < b < c", "<", "<="));
});
