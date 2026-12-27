import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { globSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import harness from "../../stryker.config.json" with { type: "json" };
import report from "../../scripts/stryker-report.config.mjs";
import reviewInput from "../../scripts/stryker-review-input.config.mjs";

export const suites = [
  {
    name: "harness",
    config: harness,
    tests: ["scripts/**/*.test.ts", "test/integration/validate-fixtures.test.ts"],
  },
  { name: "report", config: report, tests: ["test/report/night.test.ts"] },
  { name: "review-input", config: reviewInput, tests: ["scripts/review-input.test.ts"] },
];

export function job({ name, config, tests }, runtime, dir) {
  const files = globSync(tests);
  assert(files.length && files.every((file) => /^[\w./-]+$/.test(file)), "Unexpected test paths");
  return {
    ...config,
    commandRunner:
      runtime === "node"
        ? config.commandRunner
        : { command: "bun test " + files.map((file) => "./" + file).join(" ") },
    jsonReporter: { fileName: `${dir}/${runtime}-${name}.json` },
  };
}

// Linux alone may skip the PlistBuddy test. Bun repeats skips in its recap.
export function baseline(tap, bun, files, expected) {
  const skip = expected?.skip;
  const skipped = skip ? 1 : 0;
  const names = [...tap.matchAll(/^ok \d+ - (.+)$/gm)].map((match) => match[1]);
  const passed = [...bun.matchAll(/^\(pass\) (.+?)(?: \[[\d.]+ms\])?$/gm)]
    .map((match) => match[1])
    .sort();
  const headers = [...bun.matchAll(/^(?:::group::)?(.+\.ts):$/gm)].map((match) => match[1]).sort();
  const count = names.length;
  const pass = expected?.pass ?? count;
  assert(count && files.length && count === pass + skipped, "Unexpected test count");
  assert.deepEqual(
    names.filter((name) => / # (SKIP|TODO)\b/i.test(name)),
    skip ? [skip + " # SKIP Requires macOS PlistBuddy"] : [],
    "Unexpected Node skip",
  );
  const [detail, recap, duplicate] = bun.split(/^1 tests skipped:\n/m);
  assert(duplicate === undefined, "Duplicate Bun recap");
  const skips = (text) => [...text.matchAll(/^\(skip\) (.+)$/gm)].map((match) => match[1]);
  assert.deepEqual(skips(detail), skip ? [skip] : [], "Unexpected Bun skip");
  if (recap !== undefined) assert.deepEqual(skips(recap), [skip], "Unexpected Bun recap");
  assert.deepEqual(
    tap.match(/^# (?:tests|pass|skipped) .*$/gm),
    [`# tests ${count}`, `# pass ${pass}`, `# skipped ${skipped}`],
    "Incomplete Node baseline",
  );
  assert.deepEqual(
    bun.match(/^ +\d+ (?:pass|skip)$/gm)?.map((line) => line.trim()),
    skip ? [`${pass} pass`, "1 skip"] : [`${pass} pass`],
    "Incomplete Bun baseline",
  );
  if (expected) {
    assert.deepEqual(tap.match(/^# (?:fail|cancelled|todo) .*$/gm), [
      "# fail 0",
      "# cancelled 0",
      "# todo 0",
    ]);
    assert.deepEqual(
      bun.match(/^ +\d+ fail$/gm)?.map((line) => line.trim()),
      ["0 fail"],
    );
  }
  assert.deepEqual(bun.match(/^Ran \d+ tests across \d+ files?\./gm), [
    `Ran ${count} tests across ${files.length} file${files.length === 1 ? "" : "s"}.`,
  ]);
  assert.deepEqual(headers, files.toSorted(), "Bun test files differ");
  assert.deepEqual(
    passed,
    names.filter((name) => !name.includes(" # SKIP ")).sort(),
    "Baseline test names differ",
  );
  return count;
}

function output(command) {
  const result = spawnSync("/bin/sh", ["-c", command], {
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1" },
  });
  assert(result.status === 0, "Baseline command failed: " + command);
  return result.stdout + result.stderr;
}

export function preflight(suite, expected) {
  const node = suite.config.commandRunner.command.replace(/^node /, "node --test-reporter=tap ");
  return baseline(
    output(node),
    output(job(suite, "bun", "").commandRunner.command),
    globSync(suite.tests),
    expected,
  );
}

const statuses = [
  "Killed",
  "Survived",
  "NoCoverage",
  "Ignored",
  "Timeout",
  "RuntimeError",
  "CompileError",
];

export function inventory(report, sources) {
  const mutants = new Map();
  const counts = {};
  const ids = new Set();
  assert.deepEqual(
    Object.keys(report.files).sort(),
    Object.keys(sources).sort(),
    "Mutation files differ",
  );
  for (const [file, { source, mutants: entries }] of Object.entries(report.files)) {
    assert(
      source === sources[file] && Array.isArray(entries) && entries.length,
      "Missing mutants or stale source",
    );
    for (const {
      id,
      location: { start, end },
      mutatorName,
      replacement,
      status,
    } of entries) {
      const positions = [start.line, start.column, end.line, end.column];
      assert(
        positions.every((n) => Number.isSafeInteger(n) && n > 0) &&
          (start.line < end.line || (start.line === end.line && start.column <= end.column)),
        "Invalid mutant location",
      );
      assert(
        typeof id === "string" &&
          id &&
          !ids.has(id) &&
          typeof mutatorName === "string" &&
          mutatorName &&
          typeof replacement === "string" &&
          statuses.includes(status),
        "Invalid mutant",
      );
      ids.add(id);
      const key = JSON.stringify([file, ...positions, mutatorName, replacement]);
      assert(!mutants.has(key), "Duplicate mutant identity");
      mutants.set(key, status);
      counts[status] = (counts[status] ?? 0) + 1;
    }
  }
  assert(mutants.size, "Empty report");
  return { mutants, counts };
}

export function compare(node, bun) {
  const issues = [];
  for (const key of new Set([...node.mutants.keys(), ...bun.mutants.keys()])) {
    const a = node.mutants.get(key) ?? null;
    const b = bun.mutants.get(key) ?? null;
    if (a !== b || ["Timeout", "RuntimeError", "CompileError"].includes(a)) {
      issues.push({ mutant: JSON.parse(key), node: a, bun: b });
    }
  }
  return issues;
}

export function runtimeVersions() {
  return {
    node: process.version,
    bun: execFileSync("bun", ["--version"], { encoding: "utf8" }).trim(),
    stryker: JSON.parse(readFileSync("node_modules/@stryker-mutator/core/package.json")).version,
  };
}

export function pair(selected, order, versions, expectations) {
  const results = {};
  const sources = {};
  for (const suite of selected) {
    results[suite.name] = { tests: preflight(suite, expectations?.[suite.name]) };
    sources[suite.name] = Object.fromEntries(
      globSync(suite.config.mutate).map((file) => [file, readFileSync(file, "utf8")]),
    );
  }
  mkdirSync("coverage/stryker-bun", { recursive: true });
  const dir = mkdtempSync("coverage/stryker-bun/run-");
  if (!expectations) console.log(dir, versions, results);
  for (const runtime of order) {
    for (const suite of selected) {
      const config = job(suite, runtime, dir);
      const configPath = `${dir}/${runtime}-${suite.name}.config.json`;
      writeFileSync(configPath, JSON.stringify(config));
      console.log(runtime, suite.name);
      const start = performance.now();
      const { status } = spawnSync(
        process.execPath,
        ["node_modules/.bin/stryker", "run", configPath],
        { stdio: expectations ? "ignore" : "inherit" },
      );
      const ms = Math.round(performance.now() - start);
      results[suite.name][runtime] = { ms, status };
    }
  }
  for (const suite of selected) {
    const result = results[suite.name];
    const inventories = {};
    for (const runtime of order) {
      const { jsonReporter, commandRunner } = job(suite, runtime, dir);
      const report = JSON.parse(readFileSync(jsonReporter.fileName, "utf8"));
      assert(
        report.config.commandRunner.command === commandRunner.command &&
          report.config.jsonReporter.fileName === jsonReporter.fileName,
        "Unexpected Stryker job",
      );
      inventories[runtime] = inventory(report, sources[suite.name]);
      result[runtime].counts = inventories[runtime].counts;
    }
    result.issues = compare(inventories.node, inventories.bun);
  }
  writeFileSync(
    dir + "/summary.json",
    JSON.stringify({ order, versions, results }, null, 2) + "\n",
  );
  console.log(dir + "/summary.json");
  return results;
}

function run() {
  const { values } = parseArgs({ options: { "bun-first": { type: "boolean" } } });
  assert(
    process.platform === "darwin" && process.versions.node.startsWith("24."),
    "Use macOS and Node 24",
  );
  const order = values["bun-first"] ? ["bun", "node"] : ["node", "bun"];
  const results = pair(suites, order, runtimeVersions());
  for (const result of Object.values(results)) {
    if (result.node.status !== 0 || result.bun.status !== 0 || result.issues.length) {
      process.exitCode = 1;
    }
  }
}

if (import.meta.main) run();
