import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isDraftRevision,
  requirementsKey,
  trustedCIChecks,
  maxCorrections,
  nextStep,
  protectedPath,
  type Review,
} from "../../scripts/review-policy.ts";

const clean: Review = {
  verdict: "clean",
  explanation: "Reviewed the diff and CI.",
  humanApprovalRequired: false,
  findings: [],
};
const blockers: Review = {
  verdict: "changes_requested",
  explanation: "Found a regression.",
  humanApprovalRequired: false,
  findings: [
    {
      severity: "blocking",
      category: "other",
      location: "src/ui.ts:10",
      evidence: "Missing accessible label.",
    },
  ],
};

test("allows three corrections while still reviewing the final corrected head", () => {
  for (let attempt = 0; attempt < maxCorrections; attempt++) {
    assert.equal(nextStep(blockers, ["src/ui.ts"], attempt), "correct");
  }
  assert.equal(nextStep(blockers, ["src/ui.ts"], maxCorrections), "escalate");
  assert.equal(nextStep(clean, ["src/ui.ts"], maxCorrections), "clean");
});

test("inconsistent reviews cannot produce a clean outcome", () => {
  assert.equal(nextStep({ ...blockers, verdict: "clean" }, [], 0), "escalate");
  assert.equal(nextStep({ ...clean, verdict: "changes_requested" }, [], 0), "escalate");
});

test("sensitive paths and even advisory security findings escalate", () => {
  for (const path of [
    ".github/workflows/ci.yml",
    "app/ios/App.ts",
    "src/healthkit.ts",
    "App.entitlements",
    "src/health-data/export.ts",
  ]) {
    assert.equal(protectedPath(path), true);
    assert.equal(nextStep(blockers, [path], 0), "escalate");
    assert.equal(nextStep(clean, [path], 0), "clean");
  }
  assert.equal(
    nextStep(
      {
        ...clean,
        findings: [
          {
            severity: "advisory",
            category: "security",
            location: "src/ui.ts:2",
            evidence: "Security concern.",
          },
        ],
      },
      [],
      0,
    ),
    "escalate",
  );
});

test("binds issue-backed reviews to the exact title and body", () => {
  const key = requirementsKey("issue:1", "Title", "Criteria");
  assert.equal(key, requirementsKey("issue:1", "Title", "Criteria"));
  assert.notEqual(key, requirementsKey("issue:1", "Edited title", "Criteria"));
  assert.notEqual(key, requirementsKey("issue:1", "Title", "Edited criteria"));
  assert.notEqual(key, requirementsKey("issue:2", "Title", "Criteria"));
});

test("rejects ready PRs at entry and when the snapshot transitions out of draft", () => {
  const draft = { draft: true, head: { ref: "codex/task", sha: "head" }, base: { sha: "base" } };
  const ready = { ...draft, draft: false };
  assert.equal(isDraftRevision(draft, draft), true);
  assert.equal(isDraftRevision(ready, ready), false);
  assert.equal(isDraftRevision(ready, draft), false);
  assert.equal(isDraftRevision({ ...draft, head: { ...draft.head, sha: "new" } }, draft), false);
});

test("trusted CI must cover the exact revision and every quality gate", () => {
  const evidence = {
    head: "head",
    base: "base",
    requirements: "criteria",
    checks: {
      Quality: "trusted test run",
      "Dependency audit": "trusted scan",
      "Secret scan": "trusted scan",
    },
  };
  assert.equal(trustedCIChecks(evidence, "head", "base", "criteria").length, 3);
  assert.throws(() => trustedCIChecks(evidence, "new-head", "base", "criteria"));
  assert.throws(() => trustedCIChecks(evidence, "head", "base", "new-criteria"));
  assert.throws(() => trustedCIChecks({ ...evidence, checks: {} }, "head", "base", "criteria"));
  assert.equal(protectedPath("docs/github-settings.md"), true);
});
