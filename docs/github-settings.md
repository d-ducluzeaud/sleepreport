# GitHub configuration

A repository administrator applies these settings after the initial harness setup. Use Settings → Rules → Rulesets or classic branch protection for `main`. For a public repository on GitHub Free, an active branch ruleset with **Require a pull request before merging** and an empty bypass list blocks direct updates to `main`.

1. Require pull requests, formal human approval, CODEOWNERS review, dismissal of stale approvals on pushes, approval of the most recent reviewable push by someone else, and conversation resolution. Restrict direct pushes and disallow force pushes, deletions and bypasses, including for the review identity. Ensure a second eligible maintainer is available when the owner authors a protected PR.
2. Require the branches to be up to date. Track `Quality`, `Dependency audit`, and `Secret scan` for feedback. During manual rollout, verify equivalent CI evidence for the exact revision in a credential-free environment using independently vetted test and workflow definitions. PR job names and green conclusions alone do not establish which checks ran. This rollout uses the normal PR flow without a merge queue. A merge queue needs explicit `merge_group` check support before activation.
3. Keep Actions defaults read-only. Disable Actions creating or approving PRs, and keep fork workflow settings read-only without secrets. Set the repository Actions variable `SLEEPREPORT_REVIEWER_ID` to the numeric user ID of the trusted reporting identity, obtained using `gh api user --jq .id` with that identity's credential. Observe that valid review evidence makes the advisory job pass and that a new head needs fresh evidence. Keep code, settings and credentials for the reporting identity under maintainer control.
4. Keep repository auto-merge disabled. For sensitive paths, maintain named human CODEOWNERS as the repository structure evolves. For categories that span multiple paths, apply the [human approval policy](security/approval-policy.md) during review.
5. Turn on GitHub secret scanning and push protection where available. To add advisory native Codex reviews, connect this repository in Codex settings and enable automatic review for new PRs and pushes if that trigger is offered. Test the configured trigger or use `@codex review` on a representative PR. A native comment, reaction or lack of findings does not provide the controller's commit-specific evidence or count toward a formal approval.

[GitHub protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) · [Required checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks) · [Codex GitHub review](https://learn.chatgpt.com/docs/third-party/github)

## Commit signing

Prefer verified SSH signatures for maintainer commits. If the repository will require signatures, provision a separate signing identity for the controller, enable commit signing in its trusted Git configuration, and verify a correction commit on GitHub before turning on the rule. Keep the signing key outside the Codex permission profile. GitHub evaluates signatures for commits introduced by a PR even when the final merge is a squash. [GitHub signature verification](https://docs.github.com/en/authentication/managing-commit-signature-verification/about-commit-signature-verification) · [Required signed commits](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#require-signed-commits)

## Review evidence and merge enforcement

The `Independent review evidence (advisory)` job is visible on each PR. GitHub evaluates its workflow definition from the proposed changes, so branch rules must exclude this job and its former name, `Independent review`. A maintainer independently verifies the latest report directly from GitHub before approving and immediately before merging. Inspect the reporter's immutable user ID, review state, and exact head and base, and check that the latest report is clean. The following read-only verifier can be run from an already vetted copy outside the candidate checkout.

```sh
bash verify-review-evidence.sh <pr-number> <reporter-id> --issue <issue-number>
bash verify-review-evidence.sh <pr-number> <reporter-id> --requirements-file <trusted-file>
```

For machine-enforced review in the future, use a protected organization ruleset workflow or an external GitHub App that evaluates review evidence from trusted code and publishes a distinct check. Configure the branch rule to accept this source only. Verify stale-head handling, revocation after edited or dismissed reviews, and rejection of candidate-defined evidence before enabling automatic merging. Maintainers provide the enforcement during this rollout. Coordinate exclusive control of the report, requirements source and target branch through the final validation and merge. If the relevant actors or automations cannot be coordinated, keep the PR pending. Stop if evidence is cancelled, dismissed, superseded or mismatched, or if the requirements have changed. The verifier re-reads the latest report after checking the current head, base and requirements to detect concurrent evidence changes. Immediately before merging, recheck verified CI evidence, the review report and current human approvals and conversations. Have GitHub match the head checked by the maintainer with `gh pr merge --match-head-commit <verified-head>` and the repository-approved merge method.

## First review while main contains only the baseline

For the bootstrap repository owner `d-ducluzeaud`, the trusted verifier reporter ID is `322582907`. Configure the Actions variable in a separate deployment if you want the advisory job. Run the reviewer in a fresh read-only Codex session with the candidate checkout and no publisher token. From a separate trusted context, verify the draft PR's current base and head and publish the genuine verdict using the installed GitHub CLI. Submit a `COMMENT` review to the PR Reviews API with `commit_id` set to the observed head. Its first line follows this format:

```text
<!-- sleepreport-review:v2 base=<base-sha> head=<head-sha> requirements=<requirements-key> verdict=<clean-or-escalate> -->
```

Use the canonical key from the criteria actually reviewed. For a file, hash the UTF-8 compact JSON array of the title `Maintainer-provided requirements` and the exact body, and prefix the SHA-256 with `file:`. For an issue, hash its title and nullable body in the same format, and prefix it with `issue:<number>:`. Keep the original bootstrap criteria in a trusted file outside the candidate checkout.

Use `clean` only for an independent result with no blocking or security findings. Include the findings and human approval requirement in the report. Verify the resulting report from the trusted verifier and obtain the separate human approval. Run the authenticated controller from protected, reviewed `main` once deployed. Keep the candidate checkout isolated from publishing credentials throughout bootstrap.
