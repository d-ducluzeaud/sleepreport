import assert from "node:assert/strict";
import { appendFileSync } from "node:fs";
import reference from "./results/node-first.json" with { type: "json" };
import { pair, runtimeVersions, suites } from "./run.mjs";

const expectations = {
  harness: {
    pass: 48,
    skip: "rejects a different bundle identifier before invoking Xcode",
    mutants: 505,
    timeouts: 0,
  },
  report: { pass: 71, mutants: 344, timeouts: 4 },
  "review-input": { pass: 13, mutants: 275, timeouts: 2 },
};

function positive(value) {
  assert(Number.isSafeInteger(value) && value > 0);
  return value;
}

export function plan(group, env) {
  assert(group === "harness" || group === "report-review-input");
  const read = (key) => {
    assert(/^[1-9]\d*$/.test(env[key]));
    return positive(Number(env[key]));
  };
  return {
    group,
    selected: suites.filter(({ name }) =>
      group === "harness" ? name === "harness" : name !== "harness",
    ),
    order: read("GITHUB_RUN_ATTEMPT") % 2 ? ["node", "bun"] : ["bun", "node"],
    setup: read("NODE_SETUP_MS"),
    npm: read("NPM_MS"),
    bun: read("BUN_MS"),
  };
}

export function summarize({ group, selected, order, setup, npm, bun }, versions, results) {
  const totals = { node: setup + npm, bun: setup + npm + bun };
  const lines = [
    `### Stryker pilot · ${group} (Linux)`,
    "",
    "```text",
    `node=${versions.node} bun=${versions.bun} stryker=${versions.stryker} order=${order.join(",")}`,
    `node_setup_ms=${setup} npm_ms=${npm} bun_install_ms=${bun}`,
  ];
  for (const { name } of selected) {
    const { pass, skip, mutants, timeouts } = expectations[name];
    const result = results[name];
    const skipped = skip ? 1 : 0;
    assert.equal(result.tests, pass + skipped);
    assert.equal(result.issues.length, timeouts);
    // Compare complete identities, including the replacement, without publishing source.
    const known = reference.results[name].issues;
    assert.deepEqual(new Set(result.issues), new Set(known));
    assert.deepEqual(result.node.counts, result.bun.counts);
    const counts = result.node.counts;
    assert(Object.keys(counts).every((key) => ["Killed", "Survived", "Timeout"].includes(key)));
    const { Killed, Survived = 0, Timeout = 0 } = counts;
    assert.equal(Timeout, timeouts);
    assert.equal(Killed + Survived + Timeout, mutants);
    lines.push(`${name} pass=${pass} skip=${skipped} mutants=${mutants}`);
    for (const runtime of order) {
      const { ms, status } = result[runtime];
      assert.equal(status, 0);
      totals[runtime] += positive(ms);
      lines.push(
        `${runtime} status=${status} ms=${ms} Killed=${Killed} Survived=${Survived} Timeout=${Timeout}`,
      );
    }
    for (const {
      mutant: [file, line, column, , , operator],
      node,
      bun,
    } of known) {
      assert(node === "Timeout" && bun === "Timeout");
      assert(/^[\w./-]+$/.test(file) && /^\w+$/.test(operator));
      lines.push(`Timeout on both: ${file}:${line}:${column} ${operator}`);
    }
  }
  const outputs = `node_ms=${positive(totals.node)}\nbun_ms=${positive(totals.bun)}\n`;
  lines.push(outputs.trimEnd(), "```", "");
  return { body: lines.join("\n"), outputs };
}

if (import.meta.main) {
  let stage = "setup";
  try {
    assert(process.platform === "linux" && process.argv.length === 3);
    const config = plan(process.argv[2], process.env);
    const versions = runtimeVersions();
    assert(/^v24\.\d+\.\d+$/.test(versions.node) && versions.bun === "1.5.0");
    assert(/^\d+\.\d+\.\d+$/.test(versions.stryker));
    stage = "preflight or Stryker execution";
    const results = pair(config.selected, config.order, versions, expectations);
    stage = "inventory, status or timeout comparison";
    const { body, outputs } = summarize(config, versions, results);
    stage = "output";
    console.log(body);
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, body);
    appendFileSync(process.env.GITHUB_OUTPUT, outputs);
  } catch {
    console.error(`Linux pilot failed during ${stage}.`);
    process.exitCode = 1;
  }
}
