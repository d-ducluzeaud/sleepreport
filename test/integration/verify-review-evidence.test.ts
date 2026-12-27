import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { requirementsKey } from "../../scripts/review-policy.ts";

const head = "a".repeat(40);
const base = "b".repeat(40);
const issue = { title: "Calendar", body: "Keyboard selection" };
const key = requirementsKey("issue:1", issue.title, issue.body);
const marker = `<!-- sleepreport-review:v2 base=${base} head=${head} requirements=${key} verdict=clean -->`;
const flag = "Human approval required by policy: **no**";
const report = [
  marker,
  "## Independent Codex review",
  "",
  `Reviewed commit: \`${head}\``,
  "",
  "Outcome: **clean**",
  "",
  "Automatic correction attempts used: **0/3**",
  "",
  flag,
  "",
  "```text",
  "Reviewed",
  "```",
].join("\n");

test("batch verification needs an explicit low-risk report and fails closed on a later decision", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "review-evidence-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const pr = {
    state: "open",
    head: { sha: head },
    base: { ref: "main", sha: base, repo: { full_name: "d-ducluzeaud/sleepreport" } },
  };
  writeFileSync(
    join(dir, "gh"),
    `#!/bin/sh
set -eu
case "$*" in
 */pulls/2) echo '${JSON.stringify(pr)}' ;;
 */issues/1) echo '${JSON.stringify(issue)}' ;;
 */reviews?per_page=100) printf '%s\\n' "$REVIEWS" ;;
 *) exit 99 ;;
esac
`,
    { mode: 0o700 },
  );
  function verify(bodies: string[], option = ["--batch"], source = ["--issue", "1"]) {
    const reviews = bodies.map((body, id) => ({
      body,
      id: id + 1,
      user: { id: 3 },
      state: "COMMENTED",
      commit_id: head,
      html_url: "https://github.com/d-ducluzeaud/sleepreport/pull/2#pullrequestreview-1",
    }));
    const result = spawnSync(
      "bash",
      ["scripts/verify-review-evidence.sh", "2", "3", ...source, ...option],
      {
        encoding: "utf8",
        env: { PATH: dir + ":" + process.env["PATH"], REVIEWS: JSON.stringify([reviews]) },
      },
    );
    assert.equal(result.error, undefined);
    return result.status;
  }
  const file = join(dir, "requirements.md");
  const source = ["--requirements-file", file];
  const content = "Keyboard selection\n";
  const fileReport = report.replace(
    key,
    requirementsKey("file", "Maintainer-provided requirements", content),
  );
  writeFileSync(file, content);
  assert.equal(verify([fileReport], ["--batch"], source), 0);
  writeFileSync(file, content + "Changed");
  assert.notEqual(verify([fileReport], ["--batch"], source), 0);
  const sensitive = report.replace("**no**", "**yes**");
  assert.equal(verify([sensitive], []), 0);
  assert.equal(verify([report]), 0);
  assert.notEqual(verify([report], ["--typo"]), 0);
  for (const denied of [
    marker,
    sensitive,
    report.replace(flag, ""),
    report.replace(head, base),
    report.replace("**clean**", "**escalate**"),
    sensitive + "\n" + flag,
    report + "\n" + flag,
    report.replace("0/3", "4/3"),
    report + "\nOutcome: **escalate**\n```",
    report.replace("Reviewed\n```", "  \n```"),
    report.replace("\n\nOutcome", "\nBlocked\nOutcome"),
    report.slice(0, report.indexOf(flag) + flag.length),
  ]) {
    assert.notEqual(verify([report, denied]), 0);
  }
});
