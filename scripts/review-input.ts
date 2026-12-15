import { Ajv, type Schema } from "ajv";
import {
  maxCorrections,
  qualityChecks,
  reviewSchema,
  trustedCIChecks,
  type Review,
} from "./review-policy.ts";

export const repository = "d-ducluzeaud/sleepreport";
export type Pull = {
  number: number;
  draft: boolean;
  base: { sha: string };
  head: { ref: string; sha: string };
};
export type Check = { name: string; bucket: string; link: string; workflow: string };
type Revision = { head: string; base: string; requirements: string };
type Receipt = {
  id: number;
  state: string;
  user: { id: number };
  commit_id: string;
  html_url: string;
};

const ajv = new Ajv();

// Every declared field is required. Only GitHub responses may include unrelated fields.
function object(properties: Record<string, Schema>, additionalProperties = false) {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties };
}

// JSON.parse validates syntax but keeps only the last value for each name.
// In valid JSON each colon outside a string follows a quoted key and optional whitespace.
function requireUniqueKeys(input: string): void {
  const objects: Set<unknown>[] = [];
  let inString = false;
  let start = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (inString) {
      if (char === "\\") i++;
      else if (char === '"') inString = false;
    } else if (char === '"') {
      start = i;
      inString = true;
    } else if (char === "{") {
      objects.push(new Set());
    } else if (char === "}") {
      objects.pop();
    } else if (char === ":") {
      const keys = objects.at(-1)!;
      const key: unknown = JSON.parse(input.slice(start, i));
      if (keys.has(key)) throw new SyntaxError();
      keys.add(key);
    }
  }
}

// Node 24 supplies the original number token to the reviver. Check only the
// digits right of the shifted decimal point, without expanding large exponents.
function hasFraction(token: string): boolean {
  const [mantissa = "", exponent = "0"] = token.split(/[eE]/);
  const places = (mantissa.split(".")[1]?.length ?? 0) - Number(exponent);
  return places > 0 && /[1-9]/.test(mantissa.replace(".", "").slice(-places));
}

function decoder<T>(source: string, schema: Schema) {
  const valid = ajv.compile<T>(schema);
  return (input: string): T => {
    let value: unknown;
    const metadata: Array<() => void> = [];
    try {
      value = JSON.parse(
        input,
        function (this: Record<string, unknown>, key, item: unknown, context?: { source: string }) {
          // A fraction can round to an integer, even zero. Make it fail integer
          // schemas, then restore values allowed as unrelated GitHub metadata.
          if (
            typeof item === "number" &&
            Number.isInteger(item) &&
            (!context || hasFraction(context.source))
          ) {
            metadata.push(() => {
              this[key] = item;
            });
            return NaN;
          }
          return item;
        },
      );
      requireUniqueKeys(input);
    } catch {
      // SyntaxError messages can include excerpts from the untrusted input.
      throw new Error(`Escalation: invalid JSON from ${source}.`);
    }
    if (!valid(value)) throw new Error(`Escalation: invalid data from ${source}.`);
    for (const restore of metadata) restore();
    return value;
  };
}

const id = { type: "integer", minimum: 1, maximum: Number.MAX_SAFE_INTEGER };
const text = { type: "string", pattern: "\\S" };
const sha = { type: "string", pattern: "^(?:[a-f0-9]{40}|[a-f0-9]{64})$" };
const repo = object({ full_name: { const: repository } }, true);

export const parseActor = decoder<{ id: number; login: string }>(
  "GitHub publisher",
  object(
    {
      id,
      login: { type: "string", pattern: "^[a-zA-Z0-9][a-zA-Z0-9-]*$" },
    },
    true,
  ),
);

const pull = decoder<Pull>(
  "GitHub draft PR",
  object(
    {
      number: id,
      state: { const: "open" },
      draft: { const: true },
      base: object({ ref: { const: "main" }, sha, repo }, true),
      head: object(
        { ref: { type: "string", pattern: "^codex/[a-zA-Z0-9][a-zA-Z0-9/_-]*$" }, sha, repo },
        true,
      ),
    },
    true,
  ),
);

export function parsePull(input: string, number: string): Pull {
  const pr = pull(input);
  if (String(pr.number) !== number) throw new Error("Escalation: unexpected GitHub PR.");
  return pr;
}

const issue = decoder<{ number: number; title: string; body: string | null }>("GitHub issue", {
  ...object({ number: id, title: text, body: { type: ["string", "null"] } }, true),
  not: { required: ["pull_request"] },
});

export function parseIssue(input: string, number: string) {
  const requirements = issue(input);
  if (String(requirements.number) !== number)
    throw new Error("Escalation: unexpected GitHub issue.");
  return requirements;
}

const checks = decoder<Check[]>("GitHub checks", {
  type: "array",
  items: object(
    {
      name: text,
      bucket: { enum: ["pass", "fail", "pending", "skipping", "cancel"] },
      link: { type: "string" },
      workflow: { type: "string" },
    },
    true,
  ),
});

export function parseChecks(input: string): Check[] {
  // Only the requested metadata should reach the reviewer prompt.
  return checks(input).map(({ name, bucket, link, workflow }) => ({
    name,
    bucket,
    link,
    workflow,
  }));
}

const revisionFields = { head: sha, base: sha, requirements: text };
const ledger = decoder<Revision & { attempts: number }>(
  "run ledger",
  object({
    ...revisionFields,
    attempts: { type: "integer", minimum: 0, maximum: maxCorrections },
  }),
);

export function parseState(input: string, expected: Revision) {
  const state = ledger(input);
  if (
    state.head !== expected.head ||
    state.base !== expected.base ||
    state.requirements !== expected.requirements
  ) {
    throw new Error("Escalation: reconcile the run ledger with the reviewed revision.");
  }
  return state;
}

const evidence = decoder(
  "trusted CI",
  object({
    ...revisionFields,
    checks: object(Object.fromEntries(qualityChecks.map((name) => [name, text]))),
  }),
);

export function parseTrustedCI(input: string, expected: Revision): string[] {
  return trustedCIChecks(evidence(input), expected.head, expected.base, expected.requirements);
}

const review = decoder<Review>("independent review", reviewSchema);

export function parseReview(input: string): Review {
  const result = review(input);
  const blocking = result.findings.some((finding) => finding.severity === "blocking");
  if (
    !result.explanation.trim() ||
    result.findings.some((finding) => !finding.location.trim() || !finding.evidence.trim()) ||
    (result.verdict === "clean" &&
      (blocking || result.findings.some((finding) => finding.category === "security"))) ||
    (result.verdict === "changes_requested" && !blocking)
  )
    throw new Error("Escalation: incomplete or contradictory independent review.");
  return result;
}

export const fixerSchema = object({ patch: { type: "string" } });
const fix = decoder<{ patch: string }>("Fixer", fixerSchema);

export function parsePatch(input: string): string {
  const { patch } = fix(input);
  if (!patch.trim()) throw new Error("Escalation: empty Fixer patch.");
  return patch;
}

const receipt = decoder<Receipt>(
  "GitHub review POST",
  object(
    {
      id,
      state: { const: "COMMENTED" },
      user: object({ id }, true),
      commit_id: sha,
      html_url: text,
    },
    true,
  ),
);

export function parseReceipt(
  input: string,
  number: string,
  head: string,
  publisher: number,
): string {
  const result = receipt(input);
  if (
    result.user.id !== publisher ||
    result.commit_id !== head ||
    result.html_url !==
      `https://github.com/${repository}/pull/${number}#pullrequestreview-${result.id}`
  ) {
    throw new Error(
      "Escalation: unexpected GitHub review after POST. Verify publication manually.",
    );
  }
  return result.html_url;
}
