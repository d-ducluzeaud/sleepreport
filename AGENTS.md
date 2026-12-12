# SleepReport engineering instructions

SleepReport is bootstrapping its development harness. Work from a GitHub issue on a `codex/*` feature branch and keep changes within its acceptance criteria.

1. Start a Planner session for the issue. Record the acceptance criteria, risk classification and any ADR in the issue or PR.
2. Start a separate Developer session on the feature branch. Run `npm ci --ignore-scripts` and `npm run verify`, then open a draft PR with the head commit and verification evidence.
3. Run the independent review loop after the PR opens. Follow the [operating guide](docs/development.md) and [approval policy](docs/security/approval-policy.md).

Role skills and the [official Expo skills](docs/expo-skills.md) live in `.agents/skills/`. Follow the [Expo architecture](docs/architecture.md) for routing, capability boundaries and native adapters. Use synthetic health fixtures only. Keep real health data, credentials and production access out of Codex sessions, CI and GitHub. Escalate when security or medical validation is uncertain. Preserve branch protection and required approvals.

## Testing Rules

- Run the tests relevant to each pull request. Record the commands, outcomes, and reasons for any checks you could not run. Attach screenshots when a change affects visible behavior or when they help reviewers verify the result. Use synthetic data and keep private information out of captures.
- Add colocated behavioral tests for every new or changed decision. Cover the expected behavior, rejection paths, and applicable boundaries. Keep route integration tests outside `src/app/` and use synthetic fixtures for health-related behavior.
- Keep the coverage and mutation gates passing in `npm run verify`. Add new critical decision modules to the mutation scope with tests that kill the relevant mutants. Review surviving mutants before merging changes to critical logic.
- Treat changes that lower thresholds, exclude files or suppress mutants as changes to a quality gate. Record a specific rationale and obtain independent review and maintainer authorization.

## Code Review Rules

- Flag HealthKit permission expansion, health-data logging, or changes to storage, transmission and export boundaries that need human approval or stronger privacy controls.
- Treat medical-calculation changes without representative, synthetic validation as blocking. Check units, time boundaries and assumptions before accepting a result.
- Treat changes that allow mutable, stale, or self-reported evidence to satisfy a merge gate as blocking. Check that reviews are bound to the exact PR head and that GitHub policy remains authoritative.

Use the vendored Expo skills as references. Execute Expo tooling from reviewed, lockfile-pinned dependencies. Upstream commands with floating versions (including `@latest`) and scripts that fetch and run or surface remote content require separate maintainer vetting.
