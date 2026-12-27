# GitHub configuration

A repository administrator applies these settings after the initial harness setup. Use Settings → Rules → Rulesets or classic branch protection for `main`. For a public repository on GitHub Free, an active branch ruleset with **Require a pull request before merging** and an empty bypass list blocks direct updates to `main`.

1. Require pull requests and disallow direct pushes, force pushes, deletions and bypasses, including for the review identity. During solo maintenance, verify the owner's active authorization for each merge, including eligibility under any ordered delegation. When there are multiple maintainers, configure formal non-author approvals, CODEOWNERS review, stale approval dismissal, approval by someone other than the last pusher and conversation resolution. Follow the [human approval policy](security/approval-policy.md) in both cases.
2. Require branches to be up to date and require the `Quality` status check from GitHub Actions. It requires success from `Verification`, `Dependency audit`, `Secret scan` and [all four mutation jobs](development.md#test-coverage-and-mutation). During manual rollout, retain separate evidence for `Quality`, `Dependency audit` and `Secret scan`. Verify all three on the exact revision in a credential-free environment using independently vetted test and workflow definitions. PR job names and green conclusions alone do not establish which checks ran. This rollout uses the normal PR flow without a merge queue. A merge queue needs explicit `merge_group` check support before activation.
3. Keep Actions defaults read-only. Disable Actions creating or approving PRs, and keep fork workflow settings read-only without secrets. Set the repository Actions variable `SLEEPREPORT_REVIEWER_ID` to the numeric user ID of the trusted reporting identity, obtained using `gh api user --jq .id` with that identity's credential. Observe that valid review evidence makes the advisory job pass and that a new head needs fresh evidence. Keep code, settings and credentials for the reporting identity under maintainer control.
4. Keep repository auto-merge disabled. For sensitive paths, maintain named human CODEOWNERS as the repository structure evolves. For categories that span multiple paths, apply the [human approval policy](security/approval-policy.md) during review.
5. Turn on GitHub secret scanning and push protection where available. To add advisory native Codex reviews, connect this repository in Codex settings and enable automatic review for new PRs and pushes if that trigger is offered. Test the configured trigger or use `@codex review` on a representative PR. A native comment, reaction or lack of findings does not provide the controller's commit-specific evidence or count toward a formal approval.

[GitHub protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) · [Required checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks) · [Codex GitHub review](https://learn.chatgpt.com/docs/third-party/github)

## Dependency updates and code scanning

### Expo Doctor

The [Expo Doctor workflow](../.github/workflows/expo-doctor.yml) runs online daily at 06:17 UTC on protected `main`. Once it reaches the default branch, run `gh workflow run expo-doctor.yml --ref main` to establish a baseline. Confirm the commit and result in Actions. Keep this workflow outside required checks. A failure stays visible independently of [offline verification](development.md#expo-checks) and **Quality**.

On failure, inspect the failing step and reproduce on the same SHA with `npm ci --ignore-scripts` and `npm run expo:doctor`. Retry after a service outage. For persistent compatibility warnings, compare installed versions with the supported SDK, check pending Dependabot patches and open an issue for any missing coordinated update. Verify recovery on `main` after the reviewed fix lands.

### Dependabot

With owner authorization, check **Settings → Advanced Security**. Confirm the dependency graph is active, enable **Dependabot alerts** for notifications and separately enable **Dependabot security updates** for fix PRs. Keep **Grouped security updates** disabled. Check the effective settings and [security update configuration](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/configure-security-updates) even if version update PRs are arriving.

Once [dependabot.yml](../.github/dependabot.yml) reaches `main`, check the Dependabot update logs. Confirm that npm scans both `/package.json` and `/benchmarks/test-runners/package.json` and that the GitHub Actions job scans `/.github/workflows/`. Both jobs run [Monday through Friday](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference#interval). The limits are five open version PRs for npm and two for GitHub Actions.

The two npm patch groups serve different purposes.

- `expo-sdk` groups eligible patches for `expo`, `expo-*`, `@expo/*` and `jest-expo` across runtime and development dependencies. Review `expo-doctor` separately as tooling. Coordinate Expo minor and major releases and all React, React DOM and React Native updates manually against the supported SDK.
- `development-tools` groups patches for dependency-cruiser, Knip, Oxfmt and Oxlint. Review major upgrades to TypeScript, Node and React types, and React testing tools separately. Their minor and patch releases remain eligible for individual PRs.

These [SemVer filters](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/manage-your-dependency-security/controlling-dependencies-updated) and PR limits apply to version updates. Triage vulnerable packages promptly even if a fix requires a coordinated upgrade or Dependabot cannot open a PR.

Review exact npm versions, lockfile changes and full action SHAs against upstream releases. Preserve CODEOWNERS review for manifests, lockfiles and `.github/`. The [controller](development.md) accepts only same-repository `codex/*` drafts against `main`. For `dependabot/*`, reproduce the vetted update on a fresh `codex/*` draft with its requirements, then run the normal trusted checks, independent review and owner authorization on that draft. Close the superseded bot PR. Grant no bot merge rights.

### CodeQL

Use the checked-in [advanced setup](../.github/workflows/codeql.yml) and keep default setup off. Refer to [GitHub’s setup guide](https://docs.github.com/en/code-security/how-tos/find-and-fix-code-vulnerabilities/configure-code-scanning/configuring-advanced-setup-for-code-scanning) when enabling scanning. The two Linux jobs run extended security queries for JavaScript/TypeScript and Actions without installing project packages or building the app.

Each job requests only checkout access (`contents: read`) and results upload (`security-events: write`). Keep fork and Dependabot tokens restricted. The [pull request event supports uploads](https://docs.github.com/en/code-security/reference/code-scanning/troubleshoot-analysis-errors/resource-not-accessible) with read-only tokens. Investigate upload failures without supplying secrets, enabling privileged triggers or widening permissions.

Check both categories in code scanning on the first `main` push to establish the comparison baseline. Confirm subsequent PR comparisons, pushes and weekly Wednesday scans (04:37 UTC). Inspect both analyses for the current revision, including alerts even when jobs succeed. A missing, failed or unexpectedly cancelled scan needs investigation and a fresh result. Check event eligibility, Actions logs and upload errors. A superseded PR run needs a successful replacement.

Keep CodeQL advisory during rollout. Preserve **Quality**, dependency audit, secret scan and independent review. The maintainer triages alerts by severity and exposure, records a fix or justified dismissal and confirms resolution on rescan. Follow the [approval policy](security/approval-policy.md) for security findings and invalidate stale reviews before proceeding.

#### Swift helper

The advisory [CodeQL Swift workflow](../.github/workflows/codeql-swift.yml) runs on Wednesdays at 05:23 UTC and on manual dispatch. The weekly run checks unchanged code against updated rules as the pinned tools advance. Keep reviewing Swift changes on PRs. This job has no PR or push trigger and covers only `scripts/ios-simulator-heading.swift`.

A Linux job with no repository permissions checks the exact repository, protected `main` ref, workflow path and matching workflow and event SHAs before requesting macOS. The Mac repeats the check before checking out the event SHA. Keep the workflow and its permissions under owner review. Dispatch only the reviewed definition on `main` since a modified branch workflow can change its own checks.

One Swift scan runs at a time with a 15-minute macOS timeout. The [Intel macOS 26 image](https://github.com/actions/runner-images/blob/main/images/macos/macos-26-Readme.md) uses Xcode 26 and avoids a [Rosetta dependency for traced builds](https://codeql.github.com/docs/codeql-overview/system-requirements/). The [manual build](https://docs.github.com/en/code-security/how-tos/find-and-fix-code-vulnerabilities/manage-your-configuration/codeql-for-compiled-languages) compiles the helper to a temporary object file for [extended security queries](https://codeql.github.com/codeql-query-help/swift/). It never executes the helper, reads screenshots, installs project dependencies, builds the app or uses repository secrets.

After rollout, a maintainer can run `gh workflow run codeql-swift.yml --ref main` to establish the baseline. Verify the SHA, extraction of the helper and upload under `/language:swift` in code scanning. Review alerts even after a successful job. For missing coverage, check the guard, runner and Xcode compatibility, compiler tracing and upload logs before dispatching again. Apply the same triage and approval policy as for Linux scans. Revisit the build scope when adding Swift sources.

## Commit signing

Prefer verified SSH signatures for maintainer commits. If the repository will require signatures, provision a separate signing identity for the controller, enable commit signing in its trusted Git configuration, and verify a correction commit on GitHub before turning on the rule. Keep the signing key outside the Codex permission profile. GitHub evaluates signatures for commits introduced by a PR even when the final merge is a squash. [GitHub signature verification](https://docs.github.com/en/authentication/managing-commit-signature-verification/about-commit-signature-verification) · [Required signed commits](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#require-signed-commits)

## Review evidence and merge enforcement

The `Independent review evidence (advisory)` job is visible on each PR. GitHub evaluates its workflow definition from the proposed changes, so branch rules must exclude this job and its former name, `Independent review`. A trusted session verifies the latest report directly from GitHub before accepting a PR as eligible and again immediately before merging. Inspect the reporter's immutable user ID, review state, and exact head and base, and check that the latest report is clean. The following read-only verifier can be run from an already vetted copy outside the candidate checkout.

```sh
bash verify-review-evidence.sh <pr-number> <reporter-id> --issue <issue-number> [--batch]
bash verify-review-evidence.sh <pr-number> <reporter-id> --requirements-file <trusted-file> [--batch]
```

Append `--batch` for every verification under [ordered delegation](security/approval-policy.md#ordered-delegation). This flag is mandatory for that path. The current clean review must explicitly say `Human approval required by policy: **no**` in the controller's structured header. Obtain a fresh independent review for older reports without this classification. If the header says `yes`, require exact-revision human authorization. Never drop the flag to continue a delegated sequence.

The verifier checks review evidence only. Manually inspect the full diff, including both sides of renames, against the trusted path lists and human-review criteria. Verify scope, order, owner instructions, CI and GitHub rules separately.

For machine-enforced review in the future, use a protected organization ruleset workflow or an external GitHub App that evaluates review evidence from trusted code and publishes a distinct check. Configure the branch rule to accept this source only. Verify stale-head handling, revocation after edited or dismissed reviews, and rejection of candidate-defined evidence before enabling automatic merging.

During this rollout, maintainers enforce the [approval policy](security/approval-policy.md) for each merge, including each PR in a delegated sequence. Coordinate exclusive control of the report, requirements source and target branch through the final validation and merge. If the relevant actors or automations cannot be coordinated, keep the PR pending. Stop if evidence is cancelled, dismissed, superseded or mismatched, or if the requirements have changed. The verifier re-reads the latest report after checking the current head, base and requirements to detect concurrent evidence changes. Immediately before merging, recheck verified CI evidence, the review report, the owner's exact-revision authorization or continued eligibility under an explicit ordered delegation, any formal approvals required by the active rules and conversation resolution.

For a delegated merge, verify the authenticated repository account and confirm that the target is `main`. Query the live `rules/branches/main` endpoint immediately before merging. Confirm that a `pull_request` rule applies and inspect its governing ruleset. It must be active, cover `refs/heads/main`, list zero bypass actors, and report that the authenticated account cannot bypass it. Stop if any check fails or the evidence is unavailable. The branch's generic protected flag is insufficient to establish these rules. Have GitHub match the verified head with `gh pr merge --match-head-commit <verified-head>` and the repository-approved merge method. Use the normal PR merge operation. Never use administrator bypass, direct pushes to `main`, native auto-merge or a privileged merger bot. The controller has no merge role. [GitHub CLI merge options](https://cli.github.com/manual/gh_pr_merge)

## First review while main contains only the baseline

For the bootstrap repository owner `d-ducluzeaud`, the trusted verifier reporter ID is `322582907`. Configure the Actions variable in a separate deployment if you want the advisory job. Run the reviewer in a fresh read-only Codex session with the candidate checkout and no publisher token. From a separate trusted context, verify the draft PR's current base and head and publish the genuine verdict using the installed GitHub CLI. Submit a `COMMENT` review to the PR Reviews API with `commit_id` set to the observed head. Its first line follows this format:

```text
<!-- sleepreport-review:v2 base=<base-sha> head=<head-sha> requirements=<requirements-key> verdict=<clean-or-escalate> -->
```

Use the canonical key from the criteria actually reviewed. For a file, hash the UTF-8 compact JSON array of the title `Maintainer-provided requirements` and the exact body, and prefix the SHA-256 with `file:`. For an issue, hash its title and nullable body in the same format, and prefix it with `issue:<number>:`. Keep the original bootstrap criteria in a trusted file outside the candidate checkout.

Use `clean` only for an independent result with no blocking or security findings. Include the findings and human approval requirement in the report. Verify the resulting report from the trusted verifier and obtain the solo maintainer’s explicit authorization in the active session before a delegated merge. Run the authenticated controller from protected, reviewed `main` once deployed. Keep the candidate checkout isolated from publishing credentials throughout bootstrap.
