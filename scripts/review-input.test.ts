import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseActor,
  parseChecks,
  parseIssue,
  parsePatch,
  parsePull,
  parseReceipt,
  parseReview,
  parseState,
  parseTrustedCI,
} from "./review-input.ts";
import { requirementsKey } from "./review-policy.ts";

const json = JSON.stringify;
const head = "a".repeat(40);
const base = "9".repeat(64);
const revision = { head, base, requirements: requirementsKey("issue:1", "Task", null) };
const repo = { full_name: "d-ducluzeaud/sleepreport", metadata: 1 };

function rejects(parse: (input: string) => unknown, source: string, values: unknown[]) {
  assert.throws(() => parse("SYNTHETIC_PRIVATE_INPUT"), {
    message: `Escalation: invalid JSON from ${source}.`,
  });
  assert.throws(() => parse("null"), { message: `Escalation: invalid data from ${source}.` });
  for (const value of [{}, ...values]) {
    assert.throws(() => parse(json(value)), /^Error: Escalation: /, json(value));
  }
}

test("duplicate object keys are rejected by decoded name without revealing the input", () => {
  for (const input of [
    '{"id":0,"login":"tester","id":1}',
    '{"id":1,"login":"tester","\\u0069d" \n\t:1}',
    '{"id":1,"login":"tester","extra":[{"SYNTHETIC_PRIVATE_INPUT":1,"SYNTHETIC_PRIVATE_INPUT":2}]}',
    '{"id":1,"login":"tester","a\\"b":{},"a\\u0022b":null}',
    '{"id":1,"login":"tester","":1,"":2}',
  ]) {
    assert.throws(() => parseActor(input), {
      message: "Escalation: invalid JSON from GitHub publisher.",
    });
  }
});

test("sibling and nested objects may reuse keys, and quoted punctuation is data", () => {
  const actor = {
    id: 1,
    login: "tester",
    extra: [{ id: '}{": "id": \\\\' }, { id: '}{": "id": \\\\' }],
    'a"b': "id",
    "a\\b": "id",
    "\\u0069d": "id",
    "": "id",
  };
  assert.deepEqual(parseActor(json(actor)), actor);
});

test("publisher identity needs a positive safe ID and a login safe for Git", () => {
  const actor = { id: 1, login: "Tester-0", extra: true };
  for (const id of [1, Number.MAX_SAFE_INTEGER]) {
    assert.deepEqual(parseActor(json({ ...actor, id })), { ...actor, id });
  }
  rejects(parseActor, "GitHub publisher", [
    ...[0, -1, 0.5, 1.5, Number.MAX_SAFE_INTEGER + 1, "1", [1], undefined].map((id) => ({
      ...actor,
      id,
    })),
    ...[undefined, null, 2, ["test"], "", "-test", "u\n", "a@b", "a/b"].map((login) => ({
      ...actor,
      login,
    })),
  ]);
});

test("integer fields reject fractions even when conversion would round to a safe ID", () => {
  for (const raw of [
    "1.0000000000000001",
    "0.99999999999999999",
    "10000000000000001E-16",
    "9007199254740991.1",
    "90071992547409911.0e-1",
  ]) {
    assert.throws(() => parseActor(`{"\\u0069d":${raw},"login":"tester"}`), {
      message: "Escalation: invalid data from GitHub publisher.",
    });
  }
});

test("exact integers accept decimal and exponent notation without altering unrelated metadata", () => {
  for (const raw of [
    "1.00",
    "100e-2",
    "0.01E+2",
    "1.00E-0",
    "0.1000e1",
    "90071992547409910.00e-1",
  ]) {
    const input = `{"\\u0069d":${raw},"login":"tester",
      "extra":[{"id":2.0000000000000001},-1e-999,0.5],"number":1.0000000000000001}`;
    assert.deepEqual(parseActor(input), JSON.parse(input));
  }
});

test("only the requested open draft and same-repository codex branch can be reviewed", () => {
  const parse = (input: string) => parsePull(input, "23");
  const pr = {
    number: 23,
    draft: true,
    state: "open",
    extra: true,
    base: { ref: "main", sha: base, repo, extra: true },
    head: { ref: "codex/Task-2/sub_task", sha: head, repo, extra: true },
  };
  assert.deepEqual(parse(json(pr)), pr);
  assert.throws(
    () => parse(json(pr).replace('"number":23', '"number":23.000000000000001')),
    /invalid data/,
  );
  const fork = { full_name: "fork/sleepreport" };
  rejects(parse, "GitHub draft PR", [
    { ...pr, number: 24 },
    { ...pr, number: "23" },
    { ...pr, draft: false },
    { ...pr, draft: "true" },
    { ...pr, state: "closed" },
    { ...pr, head: null },
    { ...pr, base: null },
    { ...pr, base: { ...pr.base, ref: "other" } },
    ...[null, fork, {}].flatMap((repo) => [
      { ...pr, head: { ...pr.head, repo } },
      { ...pr, base: { ...pr.base, repo } },
    ]),
    ...["main", "codex/", "codex/-bad", "codex/a b", ["codex/a"]].map((ref) => ({
      ...pr,
      head: { ...pr.head, ref },
    })),
    ...[head.slice(1), head + "a", base.slice(1), base + "0", "g".repeat(40), [head], null].flatMap(
      (sha) => [
        { ...pr, head: { ...pr.head, sha } },
        { ...pr, base: { ...pr.base, sha } },
      ],
    ),
  ]);
});

test("issue requirements preserve nullable and empty bodies but reject PRs and absent fields", () => {
  const parse = (input: string) => parseIssue(input, "1");
  const issue = { number: 1, title: "Task", body: null, extra: 1 };
  assert.throws(
    () => parse(json(issue).replace('"number":1', '"number":1.0000000000000001')),
    /invalid data/,
  );
  for (const body of [null, "", "Requirements"]) {
    assert.deepEqual(parse(json({ ...issue, body })), { ...issue, body });
  }
  rejects(parse, "GitHub issue", [
    { ...issue, number: 2 },
    { ...issue, number: "1" },
    { ...issue, pull_request: null },
    { ...issue, pull_request: {} },
    ...[undefined, "", " ", 42].map((title) => ({ ...issue, title })),
    ...[undefined, {}, ["task"]].map((body) => ({ ...issue, body })),
  ]);
});

test("every check must be complete, only requested metadata reaches the prompt", () => {
  const check = {
    name: "Quality",
    workflow: "CI",
    link: "https://github.com/actions",
    bucket: "pass",
  };
  const supported = ["pass", "fail", "pending", "skipping", "cancel"].map((bucket) => ({
    ...check,
    bucket,
  }));
  assert.deepEqual(
    parseChecks(json(supported.map((item) => ({ ...item, extra: "private" })))),
    supported,
  );
  assert.deepEqual(parseChecks("[]"), []);
  rejects(parseChecks, "GitHub checks", [
    check,
    [check, null],
    [check, {}],
    [{ ...check, name: " " }],
    [{ ...check, bucket: "passed" }],
    ...Object.keys(check).flatMap((field) => [
      [{ ...check, [field]: 1 }],
      [{ ...check, [field]: undefined }],
    ]),
  ]);
});

test("a ledger binds all three revision fields and an integral count up to three", () => {
  const parse = (input: string) => parseState(input, revision);
  const state = { ...revision, attempts: 2 };
  const raw = (attempts: string) =>
    json(state).replace('"attempts":2', `"\\u0061ttempts":${attempts}`);
  for (const attempts of [
    "2.0000000000000001",
    "2.9999999999999999",
    "-1e-999",
    "9e-999999999999999999999",
    "0.20000000000000001e+1",
  ]) {
    assert.throws(() => parse(raw(attempts)), {
      message: "Escalation: invalid data from run ledger.",
    });
  }
  for (const attempts of [
    "0.000",
    "0e-999999999999999999999",
    "-0e+999",
    "2.0",
    "20E-1",
    "0.03e2",
  ]) {
    assert.equal(parse(raw(attempts)).attempts, Number(attempts));
  }
  for (const attempts of [0, 1, 2, 3]) {
    assert.deepEqual(parse(json({ ...state, attempts })), { ...state, attempts });
  }
  rejects(parse, "run ledger", [
    { ...state, head: base },
    { ...state, base: head },
    { ...state, requirements: "edited" },
    { ...state, extra: true },
    { ...state, requirements: undefined },
    ...[undefined, null, "2", 1.5, -1, 4].map((attempts) => ({ ...state, attempts })),
  ]);
});

test("trusted CI details must cover exactly the current revision and named gates", () => {
  const parse = (input: string) => parseTrustedCI(input, revision);
  const checks = { Quality: "tests", "Dependency audit": "audit", "Secret scan": "scan" };
  const ci = { ...revision, checks };
  assert.deepEqual(parse(json(ci)), [
    "Quality: tests",
    "Dependency audit: audit",
    "Secret scan: scan",
  ]);
  for (const invalid of [
    { ...ci, head: base },
    { ...ci, base: head },
    { ...ci, requirements: "edited" },
  ]) {
    assert.throws(() => parse(json(invalid)), /Trusted CI/);
  }
  rejects(parse, "trusted CI", [
    { ...ci, extra: 1 },
    { ...ci, checks: { ...checks, unknown: "passed" } },
    { ...ci, checks: [] },
    { ...ci, checks: null },
    ...[undefined, "  ", 12, ["pass"]].map((Quality) => ({
      ...ci,
      checks: { ...checks, Quality },
    })),
  ]);
});

test("reviews require complete findings and consistent decisions, including escalation", () => {
  const clean = {
    verdict: "clean",
    humanApprovalRequired: false,
    explanation: "Reviewed",
    findings: [],
  };
  const note = {
    severity: "advisory",
    category: "other",
    location: "src/a.ts:3",
    evidence: "Defect",
  };
  const blocker = { ...note, severity: "blocking" };
  const security = { ...note, category: "security" };
  const changes = { ...clean, verdict: "changes_requested", findings: [blocker] };
  for (const review of [
    clean,
    { ...clean, findings: [note], humanApprovalRequired: true },
    changes,
    { ...clean, verdict: "human_required" },
    { ...clean, verdict: "human_required", findings: [security, blocker] },
  ])
    assert.deepEqual(parseReview(json(review)), review);
  rejects(parseReview, "independent review", [
    { ...clean, extra: 1 },
    { ...clean, explanation: " " },
    { ...clean, verdict: "approved" },
    { ...clean, humanApprovalRequired: "false" },
    { ...clean, findings: {} },
    { ...changes, findings: [] },
    { ...changes, findings: [note] },
    ...[
      null,
      blocker,
      security,
      { ...note, extra: true },
      { ...note, location: " " },
      { ...note, evidence: "\t" },
      { ...note, severity: "unknown" },
      { ...note, category: "unknown" },
    ].map((finding) => ({ ...clean, findings: [note, finding] })),
  ]);
});

test("Fixer returns just a nonempty patch with whitespace preserved", () => {
  const patch = "diff --git a/a b/a\n";
  assert.equal(parsePatch(json({ patch })), patch);
  rejects(parsePatch, "Fixer", [
    { patch, extra: true },
    { patch: " " },
    { patch: [patch] },
    { patch: 1 },
  ]);
});

test("receipt identifies a comment by this publisher, on this PR and exact commit", () => {
  const parse = (input: string) => parseReceipt(input, "23", head, 2);
  const url = "https://github.com/d-ducluzeaud/sleepreport/pull/23#pullrequestreview-3";
  const receipt = {
    id: 3,
    state: "COMMENTED",
    user: { id: 2, extra: true },
    commit_id: head,
    html_url: url,
    extra: 1,
  };
  assert.equal(parse(json(receipt)), url);
  for (const id of ["2", "3"]) {
    assert.throws(
      () => parse(json(receipt).replace(`"id":${id}`, `"\\u0069d":${id}.0000000000000001`)),
      {
        message: "Escalation: invalid data from GitHub review POST.",
      },
    );
  }
  assert.throws(() => parse(json({ ...receipt, user: { id: "2" } })), {
    message: "Escalation: invalid data from GitHub review POST.",
  });
  rejects(parse, "GitHub review POST", [
    { ...receipt, id: "3" },
    { ...receipt, id: 4 },
    { ...receipt, state: "PENDING" },
    { ...receipt, user: { id: 1 } },
    { ...receipt, user: null },
    { ...receipt, commit_id: base },
    ...[
      url.replace("23#", "24#"),
      url.replace("github.com", "example.com"),
      url + "0",
      [url],
      undefined,
    ].map((html_url) => ({ ...receipt, html_url })),
  ]);
});
