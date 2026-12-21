import assert from "node:assert/strict";
import { test } from "node:test";
import { baseline, compare, inventory, job, suites } from "./run.mjs";

const tap = "ok 1 - a\nok 2 - b\nok 3 - a\n# tests 3\n# pass 3\n# skipped 0\n";
const bun =
  "x.ts:\n(pass) b [1.01ms]\n(pass) a\n(pass) a [0.01ms]\n 3 pass\nRan 3 tests across 1 file. [1ms]\n";

test("baseline checks names with multiplicity, totals, files and skips", () => {
  assert.equal(baseline(tap, bun, ["x.ts"]), 3);
  assert.throws(() => baseline(tap, bun.replace(") a\n", ") b\n"), ["x.ts"]));
  assert.throws(() => baseline(tap, bun, ["y.ts"]));
  assert.throws(() => baseline(tap, bun.replace("Ran 3", "Ran 4"), ["x.ts"]));
  assert.throws(() => baseline(tap.replace("tests 3", "tests 4"), bun, ["x.ts"]));
  assert.throws(() => baseline(tap.replace("skipped 0", "skipped 1"), bun, ["x.ts"]));
  assert.throws(() => baseline("", "", []));
});

test("each pilot job preserves the gate and isolates output", () => {
  assert.equal(suites.length, 3);
  for (const suite of suites) {
    const node = job(suite, "node", "out");
    const bun = job(suite, "bun", "out");
    assert.deepEqual(node, {
      ...suite.config,
      jsonReporter: { fileName: `out/node-${suite.name}.json` },
    });
    assert.match(bun.commandRunner.command, /^bun test /);
    assert.deepEqual(bun, {
      ...node,
      commandRunner: bun.commandRunner,
      jsonReporter: { fileName: `out/bun-${suite.name}.json` },
    });
  }
});

const mutant = {
  id: "1",
  status: "Killed",
  mutatorName: "StringLiteral",
  replacement: "",
  location: { start: { line: 1, column: 1 }, end: { line: 1, column: 3 } },
};
const sources = { "x.ts": "abc" };
function results(...mutants) {
  return inventory({ files: { "x.ts": { source: "abc", mutants } } }, sources);
}

test("comparison aligns by location and mutation, independent of IDs and order", () => {
  const other = { ...mutant, id: "2", replacement: "abc", status: "Survived" };
  const node = results(mutant, other);
  const bun = results({ ...other, id: "1" }, { ...mutant, id: "2" });
  assert.deepEqual(compare(node, bun), []);
  assert.deepEqual(node.counts, { Killed: 1, Survived: 1 });
  assert.equal(
    compare(node, results({ ...other, status: "Killed" }, { ...mutant, status: "Survived" }))
      .length,
    2,
  );
  assert.deepEqual(
    compare(results(mutant), results(other)).map(({ node, bun }) => [node, bun]),
    [
      ["Killed", null],
      [null, "Survived"],
    ],
  );
});

test("timeouts and errors remain visible, even when both runners encounter them", () => {
  for (const status of ["Timeout", "CompileError", "RuntimeError"]) {
    const failure = results({ ...mutant, status });
    assert.equal(compare(failure, failure)[0].node, status);
    assert.equal(compare(results(mutant), failure)[0].bun, status);
  }
});

test("incomplete, stale, malformed or ambiguous reports stop comparison", () => {
  for (const report of [
    null,
    {},
    { files: {} },
    { files: { "x.ts": { source: "old", mutants: [mutant] } } },
  ]) {
    assert.throws(() => inventory(report, sources));
  }
  assert.throws(() => results());
  assert.throws(() => results(mutant, { ...mutant, id: "2" }));
  assert.throws(() => results(mutant, { ...mutant, replacement: "x" }));
  for (const patch of [
    { status: "Pending" },
    { status: "unknown" },
    { mutatorName: "" },
    { replacement: 1 },
    { location: null },
    { location: { ...mutant.location, start: { line: 1, column: 4 } } },
  ]) {
    assert.throws(() => results({ ...mutant, ...patch }));
  }
});

test("Linux accepts only the PlistBuddy skip and checks grouped Bun headers", () => {
  const name = "rejects a different bundle identifier before invoking Xcode";
  const expected = { pass: 2, skip: name };
  const node = `ok 1 - ${name} # SKIP Requires macOS PlistBuddy
ok 2 - b
ok 3 - b
# tests 3
# pass 2
# fail 0
# cancelled 0
# skipped 1
# todo 0
`;
  const output = `::group::x.ts:
(skip) ${name}
(pass) b
(pass) b
::endgroup::

1 tests skipped:
(skip) ${name}

 2 pass
 1 skip
 0 fail
Ran 3 tests across 1 file. [100ms]
`;
  assert.equal(baseline(node, output, ["x.ts"], expected), 3);
  assert.throws(() => baseline(node, output, ["x.ts"]));
  assert.throws(() => baseline(node, output, ["x.ts"], { pass: 3 }));
  assert.throws(() => baseline(node, output, ["x.ts"], { ...expected, pass: 1 }));
  for (const bad of [
    output.replace("x.ts", "y.ts"),
    output.replace(" 2 pass", "1 tests skipped:\n(skip) other\n 2 pass"),
    output + "Ran 4 tests across 1 file.\n",
    output.replace(name, "other"),
    output.replace("1 skip", "2 skip"),
    output.replace("0 fail", "1 fail"),
    output.replace("(pass) b", "(pass) a"),
    output.replace("(pass) b", "(skip) b"),
    output.replace("1 file", "10 files"),
  ])
    assert.throws(() => baseline(node, bad, ["x.ts"], expected));
  for (const bad of [
    node.replace(name, "other"),
    node.replace("PlistBuddy", "other"),
    node.replace("# skipped 1", "# skipped 2"),
    node.replace("# fail 0", "# fail 1"),
  ])
    assert.throws(() => baseline(bad, output, ["x.ts"], expected));
});
