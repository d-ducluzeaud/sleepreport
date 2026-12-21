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

// The pilot targets flat tests on macOS, where the PlistBuddy test must run.
export function baseline(tap, bun, files) {
  const names = [...tap.matchAll(/^ok \d+ - (.+)$/gm)].map((match) => match[1]).sort();
  const passed = [...bun.matchAll(/^\(pass\) (.+?)(?: \[[\d.]+ms\])?$/gm)]
    .map((match) => match[1])
    .sort();
  const headers = [...bun.matchAll(/^(.+\.ts):$/gm)].map((match) => match[1]).sort();
  const count = names.length;
  assert(
    count &&
      files.length &&
      tap.includes(`# tests ${count}\n`) &&
      tap.includes(`# pass ${count}\n`) &&
      tap.includes("# skipped 0\n"),
    "Incomplete Node baseline",
  );
  assert(
    bun.includes(`Ran ${count} tests across ${files.length} file`) &&
      bun.includes(` ${count} pass\n`),
    "Incomplete Bun baseline",
  );
  assert.deepEqual(headers, files.toSorted(), "Bun test files differ");
  assert.deepEqual(passed, names, "Baseline test names differ");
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

export function preflight(suite) {
  const node = suite.config.commandRunner.command.replace(/^node /, "node --test-reporter=tap ");
  return baseline(
    output(node),
    output(job(suite, "bun", "").commandRunner.command),
    globSync(suite.tests),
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

function run() {
  const { values } = parseArgs({ options: { "bun-first": { type: "boolean" } } });
  assert(
    process.platform === "darwin" && process.versions.node.startsWith("24."),
    "Use macOS and Node 24",
  );
  const order = values["bun-first"] ? ["bun", "node"] : ["node", "bun"];
  const versions = {
    node: process.version,
    bun: execFileSync("bun", ["--version"], { encoding: "utf8" }).trim(),
    stryker: JSON.parse(readFileSync("node_modules/@stryker-mutator/core/package.json")).version,
  };
  const results = {};
  const sources = {};
  for (const suite of suites) {
    results[suite.name] = { tests: preflight(suite) };
    sources[suite.name] = Object.fromEntries(
      globSync(suite.config.mutate).map((file) => [file, readFileSync(file, "utf8")]),
    );
  }
  mkdirSync("coverage/stryker-bun", { recursive: true });
  const dir = mkdtempSync("coverage/stryker-bun/run-");
  console.log(dir, versions, results);
  for (const runtime of order) {
    for (const suite of suites) {
      const config = job(suite, runtime, dir);
      const configPath = `${dir}/${runtime}-${suite.name}.config.json`;
      writeFileSync(configPath, JSON.stringify(config));
      console.log(runtime, suite.name);
      const start = performance.now();
      const { status } = spawnSync(
        process.execPath,
        ["node_modules/.bin/stryker", "run", configPath],
        { stdio: "inherit" },
      );
      const ms = Math.round(performance.now() - start);
      results[suite.name][runtime] = { ms, status };
      if (status !== 0) process.exitCode = 1;
    }
  }
  for (const suite of suites) {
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
    if (result.issues.length) process.exitCode = 1;
  }
  writeFileSync(
    dir + "/summary.json",
    JSON.stringify({ order, versions, results }, null, 2) + "\n",
  );
  console.log(dir + "/summary.json");
}

if (import.meta.main) run();
