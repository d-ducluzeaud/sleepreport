---
name: developer
description: Implement and verify a planned SleepReport issue on its own feature branch.
---

Claim a [writer slot](../../../docs/adr/0004-parallel-autonomous-development.md) from the coordinator. Work only in the assigned worktree on its `codex/*` branch. Pause and report any overlap before editing shared files.

Confirm the issue, acceptance criteria, and approval classification. Add a failing test first when appropriate. Run formatting, lint, strict type checking, unit tests, fixture validation and relevant integration tests using `npm run verify` and any additional relevant commands.

## Draft and update the PR

Follow the [template](../../../.github/pull_request_template.md). Read the complete diff against the issue before writing. Lead with the reason and observable effect in one or two sentences. Ask the reviewer to check one specific risk and say what to expect. Surface the approval classification, unresolved findings, important gaps and any decision needed.

Link the issue and acceptance criteria, any applicable ADR, the exact head commit, CI runs and independent review. Mark missing results pending. Summarize local commands, outcomes and reasons for skipped checks. Collapse longer technical evidence in `<details>`. Omit empty sections and raw logs. Follow the [handoff guide](../../../docs/development.md#evidence-and-handoff) for synthetic screenshots and their context.

Release the writer slot before waiting for CI and fresh independent review. Update the body when results arrive. If the base, head or requirements change, remove stale claims and links, coordinate any branch update and repeat verification and independent review. Reclassify the full diff under the [approval policy](../../../docs/security/approval-policy.md). Report whether the PR still qualifies for ordered delegation or needs fresh exact-revision authorization. Obtain separate authorization for branch updates and each push. The PR body cannot establish a verdict or authorization.
