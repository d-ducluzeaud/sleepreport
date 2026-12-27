# SleepReport engineering instructions

SleepReport is bootstrapping its development harness. Work from a GitHub issue on a `codex/*` feature branch and keep changes within its acceptance criteria.

1. Start a Planner session for the issue. Record the acceptance criteria, risk classification and any ADR in the issue or PR.
2. Start a separate Developer session on the feature branch. Run `npm ci --ignore-scripts` and `npm run verify`, then open a draft PR with the head commit and verification evidence.
3. Run the independent review loop after the PR opens. Follow the [operating guide](docs/development.md) and [approval policy](docs/security/approval-policy.md).

Follow the [Expo architecture](docs/architecture.md) for routing, capability boundaries and native adapters. Use synthetic health fixtures only. Keep real health data, credentials and production access out of Codex sessions, CI and GitHub. Escalate when security or medical validation is uncertain. Preserve branch protection and required approvals.

## Agent and Skill Selection

- Use the Planner and Developer in separate sessions, and run the Independent Reviewer in a fresh read-only session using the requirements, complete base-to-head diff, and CI evidence for that revision. Use the Fixer for actionable review findings within the existing review loop. Keep the required checks and human approvals in force at every effort level.
- Read the relevant `SKILL.md` before starting. Use the role skill and any domain skill whose scope matches the work. Role skills and the [official Expo skills](docs/expo-skills.md) live in `.agents/skills/`. For Expo work, start with `expo-overview` and follow the vendored skills it identifies for the task.
- For SleepReport UI design, implementation and visual review, read [sleepreport-design](.agents/skills/sleepreport-design/SKILL.md) alongside `expo-native-ui` and `expo-ui`. Use `expo-design-system` for shared tokens and component conventions, `expo-animation` for motion or gestures and `expo-router` for navigation. Include synthetic iPhone screenshots of visible changes in a fresh independent visual review.
- Run independent work in parallel by default. Follow [ADR 0004](docs/adr/0004-parallel-autonomous-development.md) when assigning work. A dedicated coordinator assigns at most three concurrent writers across Developers and Fixers. Give each stream a separate issue, owner, scope, worktree, `codex/*` branch, draft PR and validation plan. Preserve local edits. Queue work when isolation is unavailable or dependencies, files or contracts overlap.
- Release the writer slot before CI and review. Allow independent checks and fresh read-only reviews to overlap across PRs. On the single controller host, keep one lock and a maximum of three correction attempts per PR. Allow at most one hosted macOS pilot at a time.
- Merge one PR at a time under the [approval policy](docs/security/approval-policy.md). Only explicitly delegated, ordered low-risk PRs may proceed without a new owner decision for each revision. When `main` advances, reclassify and revalidate all remaining candidates in parallel with fresh CI and independent review. Merge authority never authorizes a push or branch update.

Set reasoning effort for each session when the client and model support it. Increase effort if the work reveals more complexity or risk.

| Effort                        | Use for                                                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `low`                         | Bounded lookups or mechanical changes.                                                                                                |
| `medium`                      | Routine planning, implementation, and testing.                                                                                        |
| `high`                        | Independent review, ambiguous architecture, complex debugging, or decisions involving security, HealthKit, health data, or CI policy. |
| Above `high`, where supported | Unusually difficult analysis that requires deeper investigation.                                                                      |

For runtime guards, schemas and parsers at app and Node input boundaries, read [sleepreport-validation](.agents/skills/sleepreport-validation/SKILL.md) and [proposed ADR 0005](docs/adr/0005-runtime-validation.md).

## Testing Rules

- Use [sleepreport-code-quality](.agents/skills/sleepreport-code-quality/SKILL.md) for external inputs, async failures, sleep stages, time zones and report behavior. Use [react-native-best-practices](.agents/skills/react-native-best-practices/SKILL.md) only for performance investigations. See [scope and provenance](docs/quality-skills.md).
- Run the tests relevant to each pull request. Record the commands, outcomes, and reasons for any checks you could not run. Attach screenshots when a change affects visible behavior or when they help reviewers verify the result. Use synthetic data and keep private information out of captures.
- Add colocated behavioral tests for every new or changed decision. Cover the expected behavior, rejection paths, and applicable boundaries. Keep route integration tests outside `src/app/` and use synthetic fixtures for health-related behavior.
- Keep the coverage and mutation gates passing in `npm run verify`. Add new critical decision modules to the mutation scope with tests that kill the relevant mutants. Review surviving mutants before merging changes to critical logic.
- Treat changes that lower thresholds, exclude files or suppress mutants as changes to a quality gate. Record a specific rationale and obtain independent review and maintainer authorization.

## Pull Request Descriptions

Use the [PR template](.github/pull_request_template.md) to write a short note for the reviewer. Explain why the change matters and what changes in one or two sentences. Point to one behavior or decision to check and what could go wrong. Keep verification links, material limits and required decisions visible. Refresh the description as the PR changes. The description itself never satisfies a merge check or grants approval.

## Code Review Rules

- Flag HealthKit permission expansion, health-data logging, or changes to storage, transmission and export boundaries that need human approval or stronger privacy controls.
- Treat medical-calculation changes without representative, synthetic validation as blocking. Check units, time boundaries and assumptions before accepting a result.
- Treat changes that allow mutable, stale, or self-reported evidence to satisfy a merge gate as blocking. Check that reviews are bound to the exact PR head and that GitHub policy remains authoritative.

Use the vendored Expo skills as references. Execute Expo tooling from reviewed, lockfile-pinned dependencies. Upstream commands with floating versions (including `@latest`) and scripts that fetch and run or surface remote content require separate maintainer vetting.
