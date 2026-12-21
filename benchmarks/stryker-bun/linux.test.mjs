import assert from "node:assert/strict";
import { test } from "node:test";
import reference from "./results/node-first.json" with { type: "json" };
import { plan, summarize } from "./linux.mjs";

const env = { NODE_SETUP_MS: "100", NPM_MS: "200", BUN_MS: "400", GITHUB_RUN_ATTEMPT: "1" };
const { versions, results } = reference;

test("groups mirror the two CI jobs and retries reverse the paired order", () => {
  const harness = plan("harness", env);
  assert.deepEqual(
    harness.selected.map(({ name }) => name),
    ["harness"],
  );
  assert.deepEqual(harness.order, ["node", "bun"]);
  const { body, outputs } = summarize(harness, versions, results);
  assert.equal(outputs, "node_ms=361531\nbun_ms=314837\n");
  assert.match(body, /pass=48 skip=1/);
  assert.match(body, /Killed=495 Survived=10 Timeout=0/);
  assert.doesNotMatch(body, /review-input/);

  const other = plan("report-review-input", { ...env, GITHUB_RUN_ATTEMPT: "2" });
  assert.deepEqual(
    other.selected.map(({ name }) => name),
    ["report", "review-input"],
  );
  assert.deepEqual(other.order, ["bun", "node"]);
  const summary = summarize(other, versions, results);
  assert.equal(summary.outputs, "node_ms=30561\nbun_ms=16563\n");
  assert.match(summary.body, /Killed=339 Survived=1 Timeout=4/);
  assert.match(summary.body, /Killed=267 Survived=6 Timeout=2/);
  assert.match(summary.body, /node_setup_ms=100 npm_ms=200 bun_install_ms=400/);
  assert.doesNotMatch(summary.body, /after - before/);
  assert.equal(summary.body.match(/Timeout on both/g).length, 6);
});

test("rejects unknown groups, malformed timings and unsafe totals", () => {
  assert.throws(() => plan("report", env));
  for (const key of Object.keys(env)) {
    for (const value of [
      undefined,
      "",
      "-1",
      "0",
      "1.5",
      "1e2",
      "99999999999999999",
      "1\n::marker",
    ]) {
      assert.throws(() => plan("harness", { ...env, [key]: value }));
    }
  }
  assert.throws(() =>
    summarize(
      plan("harness", { ...env, NPM_MS: String(Number.MAX_SAFE_INTEGER) }),
      versions,
      results,
    ),
  );
});

test("only the known paired timeouts can accompany complete, matching reports", () => {
  const group = plan("report-review-input", env);
  for (const change of [
    (r) => {
      r.node.counts.Ignored = 1;
    },
    (r) => {
      r.bun.counts.Killed--;
      r.bun.counts.Survived++;
    },
    (r) => {
      r.tests--;
    },
    (r) => {
      r.node.status = 1;
    },
    (r) => {
      r.bun.status = null;
    },
    (r) => {
      r.node.ms = NaN;
    },
    (r) => {
      r.node.counts.Killed--;
      r.bun.counts.Killed--;
    },
    (r) => {
      r.bun.counts.Survived++;
    },
    (r) => {
      r.node.counts.Killed--;
      r.node.counts.Ignored = 1;
    },
    (r) => {
      r.issues[0].mutant[1]++;
    },
    (r) => {
      r.issues[0].node = "Killed";
    },
    (r) => {
      r.issues.pop();
    },
    (r) => {
      r.issues.push({ mutant: ["::marker"], node: null, bun: "Killed" });
    },
    (r) => {
      r.issues[0].node = r.issues[0].bun = "RuntimeError";
    },
  ]) {
    const changed = structuredClone(results);
    change(changed.report);
    assert.throws(() => summarize(group, versions, changed));
  }
});
