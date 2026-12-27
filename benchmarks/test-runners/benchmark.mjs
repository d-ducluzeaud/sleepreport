import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire, stripTypeScriptTypes } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import istanbulCoverage from "istanbul-lib-coverage";
import istanbulInstrument from "istanbul-lib-instrument";

const require = createRequire(import.meta.url);
const suite = "night.test.mjs";
const runners = {
  node: ["node:test", process.execPath, "--test", "--test-isolation=none", suite],
  jest: [
    "@jest/globals",
    process.execPath,
    "--experimental-vm-modules",
    require.resolve("jest/bin/jest"),
    "--config",
    '{"transform":{},"testEnvironment":"node"}',
    "--runInBand",
    "--runTestsByPath",
    suite,
  ],
  vitest: [
    "vitest",
    process.execPath,
    join(import.meta.dirname, "node_modules/vitest/vitest.mjs"),
    "run",
    "--pool=threads",
    "--maxWorkers=1",
    "--no-file-parallelism",
    suite,
  ],
  bun: ["bun:test", "bun", "test", "./" + suite],
};
const mutations = [
  ["touching-overlap", "model", "startMs < coveredUntil", "startMs <= coveredUntil"],
  ["count-awake", "model", "observedMs - stageMs.awake", "observedMs + stageMs.awake"],
  ["minute-boundary", "ui", "ms < minute", "ms <= minute"],
  ["tick-boundary", "ui", "position <= 0.8", "position < 0.8"],
];

export function mutate(source, before, after) {
  assert.equal(source.split(before).length, 2, "Expected exactly one source target");
  return source.replace(before, after);
}

export function validate(names, probe, child, mutant, start, end) {
  const { results, first, last, rssBytes } = probe;
  assert.ok(!child.error && !child.signal, "Runner crashed or timed out");
  assert.ok(
    Number.isFinite(first) &&
      Number.isFinite(last) &&
      start <= first &&
      first <= last &&
      last <= end,
    "Invalid callback timing",
  );
  assert.ok(Number.isSafeInteger(rssBytes) && rssBytes > 0, "Invalid RSS");
  assert.ok(
    Array.isArray(results) &&
      results.length === names.length &&
      results.every((result, index) => result.name === names[index]),
    "Different test sequence",
  );
  assert.ok(
    results.every(({ outcome }) => outcome === "passed" || outcome === "assertion"),
    "Unexpected callback outcome",
  );
  const failed = results.some(({ outcome }) => outcome === "assertion");
  assert.ok(mutant || !failed, "Failed baseline");
  assert.equal(child.status, failed ? 1 : 0, "Unexpected runner exit code");
  return failed ? "killed" : mutant ? "survived" : "passed";
}

function strip(path) {
  return stripTypeScriptTypes(
    readFileSync(join(import.meta.dirname, "../..", path + ".ts"), "utf8"),
  ).replaceAll('.ts"', '.mjs"');
}

async function benchmark(dir, rounds) {
  const write = (file, data) => writeFileSync(join(dir, file), data);
  copyFileSync(join(import.meta.dirname, "probe.mjs"), join(dir, "probe.mjs"));
  for (const file of ["night-cases", "presentation-cases"])
    write(file + ".mjs", strip("test/report/" + file));
  const sources = {};
  let tests = strip("test/report/night.test");
  for (const module of ["model", "ui"]) {
    const path = "src/features/report/" + module + "/night";
    sources[module] = strip(path);
    write(module + ".mjs", sources[module]);
    tests = mutate(tests, "../../" + path + ".mjs", "./" + module + ".mjs");
  }

  const register = (code) => mutate(tests, 'import { test } from "node:test";', code);
  // Collect the canonical sequence without executing any test bodies.
  write("names.mjs", register("export const names = []; const test = name => names.push(name);"));
  const { names } = await import(pathToFileURL(join(dir, "names.mjs")));
  assert.equal(names.length, 71);
  assert.equal(new Set(names).size, names.length);

  function run(runner, mutant = false) {
    const [library, command, ...args] = runners[runner];
    const hook = runner === "node" ? "after" : "afterAll";
    write(
      suite,
      register(`import { test as register, ${hook} as finish } from "${library}";
import { observe } from "./probe.mjs";
const test = observe(register, finish);`),
    );
    const file = join(dir, "probe.json");
    rmSync(file, { force: true });
    const options = {
      cwd: dir,
      timeout: 30000,
      env: { PATH: process.env.PATH, CI: "1", TZ: "UTC" },
    };
    const t0 = performance.now();
    const child = spawnSync(command, args, options);
    const t1 = performance.now();
    assert.ok(
      !child.error && !child.signal && [0, 1].includes(child.status),
      runner + " crashed or timed out",
    );
    const probe = JSON.parse(readFileSync(file, "utf8"));
    // Use epoch milliseconds across processes and monotonic time for elapsed wall time.
    const start = performance.timeOrigin + t0;
    const outcome = validate(names, probe, child, mutant, start, performance.timeOrigin + t1);
    const { first, last, rssBytes, coverage } = probe;
    return {
      outcome,
      coverage,
      metrics: {
        runner,
        startupMs: first - start,
        callbacksMs: last - first,
        wallMs: t1 - t0,
        rssBytes,
      },
    };
  }

  const order = Object.keys(runners);
  const runs = [];
  for (const runner of order) run(runner);
  for (let round = 1; round <= rounds; round++) {
    for (const runner of order) runs.push({ round, ...run(runner).metrics });
    order.push(order.shift());
  }

  // Instruments and mutations never enter the timing loop.
  const coverage = {};
  for (const [module, source] of Object.entries(sources)) {
    write(
      module + ".mjs",
      istanbulInstrument.createInstrumenter({ esModules: true }).instrumentSync(source, module),
    );
  }
  for (const runner of order) {
    const map = istanbulCoverage.createCoverageMap(run(runner).coverage);
    assert.deepEqual(map.files().sort(), ["model", "ui"]);
    const { lines, statements, functions, branches } = map.getCoverageSummary().toJSON();
    coverage[runner] = { lines, statements, functions, branches };
  }
  for (const [module, source] of Object.entries(sources)) write(module + ".mjs", source);

  const mutants = [];
  for (const [id, module, before, after] of mutations) {
    write(module + ".mjs", mutate(sources[module], before, after));
    for (const runner of order) mutants.push({ id, runner, outcome: run(runner, true).outcome });
    write(module + ".mjs", sources[module]);
  }
  const versions = {
    node: process.version,
    bun: execFileSync("bun", ["--version"], { encoding: "utf8" }).trim(),
    jest: require("jest/package.json").version,
    vitest: require("vitest/package.json").version,
  };
  return {
    platform: process.platform,
    arch: process.arch,
    versions,
    tests: names.length,
    runs,
    coverage,
    mutants,
  };
}

if (import.meta.main) {
  const [output, mode, ...extra] = process.argv.slice(2);
  assert.ok(
    output &&
      !output.startsWith("-") &&
      (mode === undefined || mode === "--smoke") &&
      !extra.length,
    "Usage: node benchmark.mjs output.json [--smoke]",
  );
  const dir = mkdtempSync(join(import.meta.dirname, ".scratch-"));
  try {
    const report = await benchmark(dir, mode ? 1 : 10);
    writeFileSync(output, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
