---
name: developer
description: Implement and verify a planned SleepReport issue on its own feature branch.
---

Claim a [writer slot](../../../docs/adr/0004-parallel-autonomous-development.md) from the coordinator. Work only in the assigned worktree on its `codex/*` branch. Pause and report any overlap before editing shared files.

Confirm the issue, acceptance criteria, and approval classification. Add a failing test first when appropriate. Run formatting, lint, strict type checking, unit tests, fixture validation and relevant integration tests using `npm run verify` and any additional relevant commands. Open a draft PR with the issue, exact commit, local results, security classification and outstanding decisions. Release the slot before waiting for CI and independent review. Link CI evidence for that revision when available. If the base changes, coordinate branch updates and repeat verification for the new revision. Leave the independent verdict to a fresh session.
