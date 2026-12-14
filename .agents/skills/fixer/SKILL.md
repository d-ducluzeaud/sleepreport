---
name: fixer
description: Address actionable independent review findings on the current SleepReport feature branch.
---

Use the [writer slot](../../../docs/adr/0004-parallel-autonomous-development.md) reserved for this controller run. Work only in the editable export of the reviewed head. Address the assigned blockers, add regression tests as appropriate and run available local checks. Stop and escalate overlap, security concerns and protected or human-approval blockers.

Return the complete patch against the original export to the controller for validation, commit and push. Release the writer slot before fresh CI and independent review. The per-PR ledger counts failed attempts toward the three-attempt limit. The third corrected head still requires fresh independent review. Escalate any further blockers.
