# Develop independent changes in parallel and merge one PR at a time

Status: Proposed

Independent issues can progress while another PR waits for CI. Each merge changes the base for every remaining PR, even when their files are disjoint. We limit concurrent writing to three streams to keep ownership and revalidation manageable. The coordinator applies these scheduling limits manually.

## Assign work

A dedicated coordinator tracks each issue, owner, scope, worktree, `codex/*` branch, draft PR, validation plan and merge order. Keep coordination separate from implementation and independent review. Give each file one writer. Sequence dependencies and shared changes such as a lockfile or API contract. If overlap emerges, pause the affected work, agree on ownership and resume the dependent change from the updated base.

Count Developers and Fixers together. Queue a fourth writer or any work that lacks isolation. Release the writer slot at handoff before CI and review. The controller can launch a Fixer immediately, so reserve capacity for each run eligible for automatic correction until it exits.

## Verify each draft independently

CI and fresh read-only reviews may overlap across PRs. Follow the [operating guide](../development.md#evidence-and-handoff) for independently vetted CI evidence, the full diff and a separate report bound to each PR's base SHA, head SHA and requirements. Run at most one [hosted macOS pilot](0003-ios-simulator-verification.md) at a time, for protected `main` only. Its result is advisory.

Use one trusted controller host per repository. Give the operator exclusive control of the draft. Use one lock per PR during each run and retain its ledger across runs. Allow at most three automatic correction attempts per PR. Count each attempt before launch, including failures. Verify and review every corrected head, including the third. Escalate further blockers, failed CI, security findings, approval-sensitive blockers and unexpected branch movement to a maintainer.

## Merge in sequence

Keep drafts pending [human authorization](../security/approval-policy.md). Confirm the controller is idle before marking a PR ready. The solo owner may explicitly delegate one merge in the active session for the named PR and full head and base SHAs. Immediately before merging, recheck the requirements, revision, trusted CI, clean independent report, approvals, conversations and GitHub rules. Condition the merge on the verified head.

After each merge or other base change, stop pending merges. Have a maintainer reconcile affected ledgers without resetting attempts. Update the next branch as needed, rerun verification and CI, obtain fresh independent review and renew authorization against the new base, even for an unchanged head. Repeat for head or requirements changes or invalidated evidence.
