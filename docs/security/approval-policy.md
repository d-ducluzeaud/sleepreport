# Human approval and merge policy

Get qualified human authorization on the latest PR head for:

- HealthKit permission changes.
- Health-data storage, transmission or export security changes.
- Native dependency upgrades with significant security implications.
- GitHub Actions permissions, secrets or repository security settings.
- Medical calculations without adequate validation.
- Any unresolved security concern.

A human approval records an explicit decision. Blocking security concerns must be addressed before merging. Treat uncertainty about a change's impact as requiring human review. The Planner classifies the issue, the Developer records the classification in the PR and the Reviewer evaluates it independently from the diff. The automated path list is a backstop. CODEOWNERS protects known sensitive paths. Apply this policy to new paths and semantic changes wherever they occur.

## Solo-maintainer authorization

While SleepReport has one human maintainer, the owner can authorize a merge even when they authored the PR. The owner reviews the changes and the independent report, then explicitly authorizes Codex to merge the named PR at its full head SHA and the base SHA presented with the evidence. Capture the authorization as an instruction from the human in the active execution session. A GitHub comment from the same API identity used by Codex cannot by itself establish human authorization. Codex reports the observed authorization source accurately. The owner can withdraw authorization before the merge.

Codex may execute this authorized merge once. A changed head, base, requirements, or invalidated evidence requires fresh review or verification as applicable and renewed authorization. A standing preference for Codex to merge does not authorize any particular revision. Existing GitHub approval requirements apply if the repository later enables them. For a multi-maintainer workflow, obtain a formal non-author approval for changes requiring human review.

## Merge eligibility

Automatic merging may only be considered after all required CI passes, the exact latest PR head receives a clean independent review, blocking security findings and review conversations are resolved, no human-approval condition applies, and GitHub settings allow it. Keep native auto-merge disabled for this rollout. The controller can publish evidence and push eligible corrections on feature branches. A maintainer can execute the merge or delegate that single operation to Codex after verification and explicit authorization.

A clean independent review documents the technical result. Any enforced CODEOWNERS and formal reviewer requirements remain effective. If a security finding appears after a clean report, halt the merge, invalidate the report through a newer escalation report or dismissal, and re-review any corrected head.

## Health data

Use hand-generated, synthetic fixtures under `fixtures/medical/`. No patient exports, production snapshots, identifiable records, or values copied from real patients belong in the repository or in CI and agent output. Fixture validation checks names, declared provenance, allowed fields, stages and timestamp ordering. Reviewers verify actual provenance and the adequacy of calculation validation. If data or credentials leak, stop publication and follow the maintainer's incident response and rotation process.

Immediately before merging, the maintainer or delegated Codex session revalidates the current head, base and requirements with the trusted review verifier, checks trusted CI evidence and confirms the required human authorization, approvals and conversation resolutions still apply. An invalidated review stops the merge. Condition the merge on the exact verified head.
