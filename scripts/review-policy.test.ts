import assert from "node:assert/strict";
import { test } from "node:test";
import { Ajv } from "ajv";
import {
  isDraftRevision,
  requirementsKey,
  reviewCheck,
  reviewSchema,
  trustedCIChecks,
  maxCorrections,
  nextStep,
  protectedPath,
  type Review,
} from "./review-policy.ts";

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

test("a protected path anywhere in a change blocks automatic correction", () => {
  const ordinary = ["src/ui.ts", "src/theme.ts"];
  const sensitive = "src/health-data/read.ts";
  assert.equal(nextStep(blockers, ordinary, 0), "correct");
  assert.equal(nextStep(blockers, [sensitive, ...ordinary], 0), "escalate");
  assert.equal(nextStep(blockers, [...ordinary, sensitive], 0), "escalate");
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

test("requires both the current revision and the expected snapshot to be drafts", () => {
  const draft = { draft: true, head: { ref: "codex/task", sha: "head" }, base: { sha: "base" } };
  const ready = { ...draft, draft: false };
  assert.equal(isDraftRevision(draft, draft), true);
  assert.equal(isDraftRevision(ready, ready), false);
  assert.equal(isDraftRevision(ready, draft), false);
  assert.equal(isDraftRevision(draft, ready), false);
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

test("binds a draft review to the target base and feature ref", () => {
  const draft = { draft: true, head: { ref: "codex/task", sha: "head" }, base: { sha: "base" } };
  assert.equal(isDraftRevision(draft, { ...draft, base: { sha: "changed" } }), false);
  assert.equal(
    isDraftRevision(draft, { ...draft, head: { ...draft.head, ref: "codex/other" } }),
    false,
  );
});

test("rejects malformed, empty or stale evidence without printing it", () => {
  const checks = { Quality: "tests", "Dependency audit": "audit", "Secret scan": "scan" };
  const evidence = { head: "head", base: "base", requirements: "criteria", checks };
  assert.deepEqual(trustedCIChecks(evidence, "head", "base", "criteria"), [
    "Quality: tests",
    "Dependency audit: audit",
    "Secret scan: scan",
  ]);
  for (const candidate of [
    null,
    { ...evidence, base: "old" },
    { ...evidence, checks: null },
    { ...evidence, checks: [] },
    { ...evidence, checks: { ...checks, "Dependency audit": "  " } },
    { ...evidence, checks: { ...checks, "Secret scan": 1 } },
  ]) {
    assert.throws(() => trustedCIChecks(candidate, "head", "base", "criteria"), /Trusted CI/);
  }
});

test("escalates unresolved decisions and does not auto-correct human-gated findings", () => {
  assert.equal(nextStep({ ...clean, verdict: "human_required" }, [], 0), "escalate");
  assert.equal(nextStep({ ...blockers, humanApprovalRequired: true }, [], 0), "escalate");
  assert.equal(nextStep({ ...clean, explanation: " " }, [], 0), "escalate");
  const [blocking] = blockers.findings;
  assert.ok(blocking);
  for (const finding of [
    { ...blocking, location: " " },
    { ...blocking, evidence: " " },
  ]) {
    assert.equal(nextStep({ ...blockers, findings: [finding] }, [], 0), "escalate");
  }
  assert.equal(
    nextStep({ ...clean, findings: [{ ...blocking, severity: "advisory" }] }, [], 0),
    "clean",
  );
});

test("protects exact root settings files while allowing nested and suffixed examples", () => {
  for (const path of [
    "package.json",
    "package-lock.json",
    "jest.config.cjs",
    "stryker.config.json",
    ".dependency-cruiser.mjs",
    ".oxlintrc.json",
    ".oxfmtrc.json",
    ".node-version",
    ".npmrc",
    ".gitmodules",
    ".gitattributes",
    "knip.config.ts",
    "tsconfig.json",
    "tsconfig.harness.json",
    "app.json",
    "eas.json",
  ]) {
    assert.equal(protectedPath(path), true, path);
    assert.equal(protectedPath(`examples/${path}`), false, `examples/${path}`);
    assert.equal(protectedPath(`${path}.example`), false, `${path}.example`);
  }
});

test("keeps repository-control files protected while allowing ordinary feature changes", () => {
  for (const path of [
    ".agents/skills/fixer/SKILL.md",
    "AGENTS.md",
    "scripts/review-policy.ts",
    "src/shared/platform/adapter.ts",
    ".codex/config.toml",
    "app.config.ts",
    "src/healthdata/read.ts",
    "src/health_data/read.ts",
    "src/health-data/read.ts",
    "src/security",
    "src/native/Adapter.swift",
    "src/transmission/send.ts",
    "src/storage/store.ts",
    "src/calculations/scoring.ts",
    "src/android/Package.kt",
    "fixtures/medical/synthetic-demo.json",
    "docs/adr/0006-merge.md",
    "Podfile",
    "Podfile.lock",
    "Package.resolved",
    "ios-config.plist",
    "App/Info.plist",
  ]) {
    assert.equal(protectedPath(path), true, path);
  }
  for (const path of [
    "src/features/home/ui/home-screen.tsx",
    "src/features/home/package.ts",
    "docs/github-settings-draft.md",
    "src/shared/platform.ts",
    "App/Info.plist.example",
  ]) {
    assert.equal(protectedPath(path), false, path);
  }
  assert.equal(reviewCheck, "Independent review evidence (advisory)");
  assert.equal(maxCorrections, 3);
});

test("the Codex review schema requires complete decisions and findings", () => {
  const validate = new Ajv().compile(reviewSchema);
  const [blocking] = blockers.findings;
  assert.ok(blocking);

  for (const verdict of ["clean", "changes_requested", "human_required"]) {
    assert.equal(validate({ ...clean, verdict }), true, verdict);
  }
  assert.equal(validate(blockers), true);
  assert.equal(
    validate({ ...clean, findings: [{ ...blocking, severity: "advisory", category: "security" }] }),
    true,
  );

  for (const field of Object.keys(clean)) {
    assert.equal(
      validate(Object.fromEntries(Object.entries(clean).filter(([key]) => key !== field))),
      false,
      `missing review field: ${field}`,
    );
  }
  for (const field of Object.keys(blocking)) {
    const incomplete: Record<string, unknown> = Object.fromEntries(
      Object.entries(blocking).filter(([key]) => key !== field),
    );
    assert.equal(
      validate({ ...clean, findings: [incomplete] }),
      false,
      `missing finding field: ${field}`,
    );
  }
  for (const invalid of [
    null,
    { ...clean, verdict: "approved" },
    { ...clean, explanation: 1 },
    { ...clean, humanApprovalRequired: "yes" },
    { ...clean, findings: {} },
    { ...clean, automatedApproval: true },
    ...[
      null,
      { ...blocking, severity: "ignored" },
      { ...blocking, category: "unknown" },
      { ...blocking, location: 42 },
      { ...blocking, evidence: ["evidence"] },
      { ...blocking, unrecognizedField: true },
    ].map((finding) => ({ ...clean, findings: [finding] })),
  ]) {
    assert.equal(validate(invalid), false);
  }
});

test("rejects a malformed machine decision even when it would otherwise be eligible", () => {
  for (const review of [
    { ...clean, verdict: "approved" },
    { ...blockers, humanApprovalRequired: "no" },
    { ...blockers, findings: [{ ...blockers.findings[0], severity: "unknown" }] },
  ]) {
    assert.equal(nextStep(review as unknown as Review, [], 0), "escalate");
  }
  assert.equal(
    requirementsKey("file", "Title", null),
    "file:f1bed9ef8cc854afa7ed15dc4b4bc711e2a4672564c673250b989cf19e709912",
  );
});
