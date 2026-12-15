import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { qualityChecks, requirementsKey } from "../../scripts/review-policy.ts";

const head = "a".repeat(40);
const base = "b".repeat(40);
const repo = { full_name: "d-ducluzeaud/sleepreport" };
const pr = {
  number: 23,
  draft: true,
  state: "open",
  head: { ref: "codex/task", sha: head, repo },
  base: { ref: "main", sha: base, repo },
};
const issue = { number: 1, title: "Test", body: null };
const revision = { head, base, requirements: requirementsKey("issue:1", issue.title, issue.body) };
const checks = qualityChecks.map((name) => ({
  name,
  workflow: "CI",
  bucket: "pass",
  link: `https://github.com/${repo.full_name}/actions/runs/1`,
}));
const receipt = {
  id: 8,
  state: "COMMENTED",
  user: { id: 2 },
  commit_id: head,
  html_url: `https://github.com/${repo.full_name}/pull/23#pullrequestreview-8`,
};
const clean = {
  verdict: "clean",
  humanApprovalRequired: false,
  explanation: "Reviewed",
  findings: [],
};
const blocking = {
  ...clean,
  verdict: "changes_requested",
  findings: [
    { category: "other", severity: "blocking", location: "src/a.ts:1", evidence: "Defect" },
  ],
};

// Resolve all controller commands inside a disposable, offline home. No real Git or agent runs.
function run(
  t: TestContext,
  review: unknown,
  response: typeof receipt | string = receipt,
  ledger?: string,
  publisherId = "2",
) {
  const home = mkdtempSync(join(tmpdir(), "review-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const directory = join(home, ".local/state/sleepreport-review/23");
  mkdirSync(directory, { recursive: true });
  const state = join(directory, "state.json");
  if (ledger !== undefined) writeFileSync(state, ledger);
  const evidence = join(home, "ci.json");
  writeFileSync(
    evidence,
    JSON.stringify({
      ...revision,
      checks: Object.fromEntries(qualityChecks.map((name) => [name, "passed"])),
    }),
  );
  function stub(name: string, script: string) {
    writeFileSync(
      join(home, name),
      `#!/bin/sh
set -eu
/bin/cat >/dev/null
echo "${name} $*" >> "$HOME/events"
${script}
`,
      { mode: 0o700 },
    );
  }
  stub(
    "gh",
    `case "$2" in
    user) echo '{"id":${publisherId},"login":"tester"}' ;;
    */pulls/23) echo '${JSON.stringify(pr)}' ;;
    */issues/1) echo '${JSON.stringify(issue)}' ;;
    */reviews) echo '${typeof response === "string" ? response : JSON.stringify(response)}' ;;
    checks) echo '${JSON.stringify(checks)}' ;;
    *) exit 1 ;;
  esac`,
  );
  stub(
    "git",
    `case "$3" in
    clone) /bin/mkdir snapshot ;;
    diff) printf 'src/a.ts\\0' ;;
    fetch|checkout|checkout-index) ;;
    *) exit 1 ;;
  esac`,
  );
  stub("which", 'echo "$HOME/codex"');
  writeFileSync(
    join(home, "review-output"),
    typeof review === "string" ? review : JSON.stringify(review),
  );
  stub(
    "codex",
    `while [ "$1" != "--output-last-message" ]; do shift; done
  case "$2" in
    */review.json) /bin/cat "$HOME/review-output" > "$2" ;;
    */fixer-output.json) echo '{"patch":"synthetic","unexpected":true}' > "$2" ;;
    *) exit 1 ;;
  esac`,
  );
  const result = spawnSync(
    process.execPath,
    [
      "scripts/review-pr.ts",
      "--exclusive-draft-control",
      "--trusted-ci-evidence",
      evidence,
      "23",
      "1",
    ],
    { env: { HOME: home, PATH: home }, encoding: "utf8", timeout: 10_000 },
  );
  assert.ifError(result.error);
  assert.equal(existsSync(join(directory, "lock")), false);
  return {
    ...result,
    events: readFileSync(join(home, "events"), "utf8"),
    state: readFileSync(state, "utf8"),
  };
}

test("a valid clean review prints the verified receipt and starts a missing ledger", (t) => {
  const result = run(t, clean);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), receipt.html_url);
  assert.deepEqual(JSON.parse(result.state), { ...revision, attempts: 0 });
});

test("malformed ledgers are preserved and never echoed or reset", (t) => {
  for (const ledger of [
    "synthetic-sensitive-input",
    JSON.stringify({ ...revision, attempts: 1, extra: true }),
    JSON.stringify({ ...revision, attempts: 3 }).replace(/}$/, ',"attempts":0}'),
    JSON.stringify({ ...revision, attempts: 2 }).replace(/2}$/, "2.0000000000000001}"),
    JSON.stringify({ ...revision, attempts: 0 }).replace(/0}$/, "-1e-999}"),
  ]) {
    const result = run(t, clean, receipt, ledger);
    assert.equal(result.status, 1);
    assert.doesNotMatch(result.stderr, /synthetic/);
    assert.match(result.stderr, /Escalation: invalid .* from run ledger/);
    assert.equal(result.state, ledger);
    assert.doesNotMatch(result.events, /clone|codex -a|\/reviews/);
  }
});

test("a rounded publisher ID stops before touching the ledger or publishing", (t) => {
  const ledger = JSON.stringify({ ...revision, attempts: 2 }, null, 2);
  const result = run(t, clean, receipt, ledger, "2.0000000000000001");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Escalation: invalid data from GitHub publisher/);
  assert.equal(result.state, ledger);
  assert.doesNotMatch(result.events, /clone|codex -a|\/reviews/);
});

test("a rounded receipt identity stops after POST without charging a correction", (t) => {
  const ledger = JSON.stringify({ ...revision, attempts: 1 });
  const response = JSON.stringify(receipt).replace('"id":2', '"id":2.0000000000000001');
  const result = run(t, blocking, response, ledger);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Escalation: invalid data from GitHub review POST/);
  assert.match(result.events, /\/reviews/);
  assert.doesNotMatch(result.events, /checkout-index|fixer-output/);
  assert.equal(result.stdout, "");
  assert.equal(result.state, ledger);
});

test("a second verdict cannot override escalation or trigger publication", (t) => {
  const ledger = JSON.stringify({ ...revision, attempts: 2 });
  const review = JSON.stringify(clean).replace(/^{/, '{"\\u0076erdict":"human_required",');
  const result = run(t, review, receipt, ledger);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Escalation: invalid JSON from independent review/);
  assert.doesNotMatch(result.stderr, /human_required/);
  assert.equal(result.stdout, "");
  assert.equal(result.state, ledger);
  assert.doesNotMatch(result.events, /\/reviews|checkout-index|fixer-output/);
});

test("contradictory reviews stop before publication", (t) => {
  const result = run(t, { ...blocking, verdict: "clean" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Escalation: incomplete or contradictory independent review/);
  assert.doesNotMatch(result.events, /\/reviews|checkout-index/);
});

test("a mismatched receipt stops after POST, before charging a correction", (t) => {
  const result = run(t, blocking, { ...receipt, commit_id: base });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Escalation: unexpected GitHub review after POST/);
  assert.match(result.events, /\/reviews/);
  assert.doesNotMatch(result.events, /checkout-index/);
  assert.deepEqual(JSON.parse(result.state), { ...revision, attempts: 0 });
  assert.equal(result.stdout, "");
});

test("invalid Fixer output charges the attempt without staging or pushing", (t) => {
  const result = run(t, blocking);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Escalation: invalid data from Fixer/);
  assert.match(result.events, /fixer-output.json/);
  assert.doesNotMatch(result.events, /rev-parse|apply|commit|push/);
  assert.deepEqual(JSON.parse(result.state), { ...revision, attempts: 1 });
});

test("a resumed ledger at the correction limit still publishes an escalation without a Fixer", (t) => {
  const ledger = JSON.stringify({ ...revision, attempts: 3 });
  const result = run(t, blocking, receipt, ledger);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Escalation: see the independent review/);
  assert.equal(result.stdout.trim(), receipt.html_url);
  assert.doesNotMatch(result.events, /checkout-index|fixer-output/);
  assert.equal(result.state, ledger);
});
