export const qualityChecks = ["Quality", "Dependency audit", "Secret scan"];
export const reviewCheck = "Independent review";
export const maxCorrections = 3;

export function protectedPath(path: string): boolean {
  return (
    /(^|\/)(?:\.github|\.agents|security|ios|android|native|healthkit|medical|health[-_]?data|storage|export|transmission|calculations)(\/|[.-]|$)/i.test(
      path,
    ) ||
    /(^|\/)(?:AGENTS\.md|Podfile(?:\.lock)?|Package\.resolved|[^/]+\.entitlements|[^/]+\.plist)$/i.test(
      path,
    ) ||
    /^(?:scripts\/|package(?:-lock)?\.json$|tsconfig\.json$|\.ox(?:lint|fmt)rc\.json$|\.dependency-cruiser\.mjs$|knip\.config\.ts$|app(?:\.config\.[^/]+|\.json)$|eas\.json$|src\/shared\/platform\/|\.node-version$|\.npmrc$|\.gitmodules$|\.gitattributes$|\.codex\/)/.test(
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
