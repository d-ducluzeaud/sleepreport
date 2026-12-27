import { createHash } from "node:crypto";

export const qualityChecks = ["Quality", "Dependency audit", "Secret scan"];
export const reviewCheck = "Independent review evidence (advisory)";
export const maxCorrections = 3;

type Revision = { draft: boolean; head: { ref: string; sha: string }; base: { sha: string } };

export function isDraftRevision(current: Revision, expected: Revision): boolean {
  return (
    current.draft === true &&
    expected.draft === true &&
    current.head.ref === expected.head.ref &&
    current.head.sha === expected.head.sha &&
    current.base.sha === expected.base.sha
  );
}

export function requirementsKey(source: string, title: string, body: string | null): string {
  const digest = createHash("sha256")
    .update(JSON.stringify([title, body]))
    .digest("hex");
  return `${source}:${digest}`;
}

type TrustedCI = {
  head: string;
  base: string;
  requirements: string;
  checks: Record<string, string>;
};

export function trustedCIChecks(value: unknown, head: string, base: string, key: string): string[] {
  const evidence = value as Partial<TrustedCI> | null;
  if (
    !evidence ||
    evidence.head !== head ||
    evidence.base !== base ||
    evidence.requirements !== key ||
    !evidence.checks ||
    typeof evidence.checks !== "object" ||
    Array.isArray(evidence.checks)
  ) {
    throw new Error("Trusted CI evidence does not match the reviewed head, base and requirements.");
  }
  return qualityChecks.map((name) => {
    const details = evidence.checks?.[name];
    if (typeof details !== "string" || !details.trim()) {
      throw new Error(`Trusted CI evidence is missing verification details for ${name}.`);
    }
    return `${name}: ${details}`;
  });
}

export function protectedPath(path: string): boolean {
  return (
    path === "docs/github-settings.md" ||
    path.startsWith("docs/adr/") ||
    /(^|\/)(?:\.github|\.agents|security|ios|android|native|healthkit|medical|health[-_]?data|storage|export|transmission|calculations)(\/|[.-]|$)/i.test(
      path,
    ) ||
    /(^|\/)(?:AGENTS\.md|Podfile(?:\.lock)?|Package\.resolved|[^/]+\.entitlements|[^/]+\.plist)$/i.test(
      path,
    ) ||
    /^(?:scripts\/|package(?:-lock)?\.json$|tsconfig(?:\.harness)?\.json$|\.ox(?:lint|fmt)rc\.json$|\.dependency-cruiser\.mjs$|knip\.config\.ts$|jest\.config\.cjs$|stryker\.config\.json$|app(?:\.config\.[^/]+|\.json)$|eas\.json$|src\/shared\/platform\/|\.node-version$|\.npmrc$|\.gitmodules$|\.gitattributes$|\.codex\/)/.test(
      path,
    )
  );
}

type Finding = {
  severity: "blocking" | "advisory";
  category: "security" | "other";
  location: string;
  evidence: string;
};

export type Review = {
  verdict: "clean" | "changes_requested" | "human_required";
  explanation: string;
  humanApprovalRequired: boolean;
  findings: Finding[];
};

export const reviewSchema = {
  type: "object",
  additionalProperties: false,
  required: ["verdict", "explanation", "humanApprovalRequired", "findings"],
  properties: {
    verdict: { enum: ["clean", "changes_requested", "human_required"] },
    explanation: { type: "string" },
    humanApprovalRequired: { type: "boolean" },
    findings: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["severity", "category", "location", "evidence"],
        properties: {
          severity: { enum: ["blocking", "advisory"] },
          category: { enum: ["security", "other"] },
          location: { type: "string" },
          evidence: { type: "string" },
        },
      },
    },
  },
};

export function nextStep(
  review: Review,
  changedPaths: string[],
  attempts: number,
): "clean" | "correct" | "escalate" {
  if (
    !review.explanation.trim() ||
    typeof review.humanApprovalRequired !== "boolean" ||
    !["clean", "changes_requested", "human_required"].includes(review.verdict) ||
    review.verdict === "human_required" ||
    review.findings.some(
      (finding) =>
        finding.category !== "other" ||
        !["blocking", "advisory"].includes(finding.severity) ||
        !finding.location.trim() ||
        !finding.evidence.trim(),
    )
  )
    return "escalate";
  const blocking = review.findings.some((finding) => finding.severity === "blocking");
  if (review.verdict === "clean" && !blocking) return "clean";
  if (
    review.verdict === "changes_requested" &&
    blocking &&
    attempts < maxCorrections &&
    review.humanApprovalRequired === false &&
    !changedPaths.some(protectedPath)
  )
    return "correct";
  return "escalate";
}
