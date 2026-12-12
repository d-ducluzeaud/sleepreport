import assert from "node:assert/strict";
import { test } from "node:test";
import {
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
  assert.equal(
    nextStep({ ...clean, verdict: "changes_requested" }, [], 0),
    "escalate",
  );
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
