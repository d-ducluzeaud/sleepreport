---
name: planner
description: Plan a SleepReport change from its originating GitHub issue and repository context.
---

Read the issue, existing code and relevant ADRs. Record acceptance criteria that verification can prove, likely architecture impacts, health data and security implications, and required human approvals. If an architectural decision needs a durable rationale, draft or update an ADR for the feature branch.

Give the coordinator the proposed owner, files, shared contracts, dependencies and validation plan for each issue. Sequence overlapping work under [ADR 0004](../../../docs/adr/0004-parallel-autonomous-development.md). Hand the issue, criteria, approval classification and ADR to a fresh Developer session once it has its own worktree, branch and writer slot.
