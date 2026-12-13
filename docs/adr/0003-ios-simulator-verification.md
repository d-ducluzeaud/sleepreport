# Stage iOS simulator verification before requiring it in CI

Status: Proposed

Linux CI checks the Expo bundles, types, architecture, and tests. An iOS simulator adds evidence that the built app installs, launches, and renders its home screen. Pilot an on-demand GitHub-hosted macOS job as an advisory check. A required native check would make macOS runner availability and test reliability conditions for merging, so consider it only after evaluating the pilot. [GitHub-hosted runner reference](https://docs.github.com/en/actions/reference/runners/github-hosted-runners#standard-github-hosted-runners-for-public-repositories)

Use the local simulator smoke check for native evidence. When the candidate predates the smoke check, use a separately reviewed tooling checkout that contains its required Expo configuration, or follow separately reviewed manual steps. Confirm the tooling uses the candidate's configured iOS bundle identifier. Record the procedure and its reviewed revision or reference. Build from a clean checkout of the exact candidate SHA and apply the procedure to that artifact, or use a Release build that meets the reuse requirements below. [Local simulator smoke test](../development.md#ios-simulator-smoke-test)

## Evidence

Run the smoke check for changes that can affect iOS installation, native configuration, startup, the home route, or the smoke script itself. Record the PR base and head SHAs, the exact source SHA of the installed build, its build or run reference, and a stable identifier for the artifact actually installed, such as a SHA-256 digest of the archive used for installation. Record the app identifier, simulator model and OS, Xcode version, and result alongside that provenance.

Reuse a simulator Release build only when the effective build inputs and embedded JavaScript match the candidate revision. Record the comparison for both revisions, including the build input fingerprint and any effective inputs it does not cover, such as the Release build configuration or toolchain, and matching digests of the installed artifact's embedded JavaScript and the candidate's Release bundle. Build from the candidate SHA if either match cannot be demonstrated. [Expo guidance on builds and bundles](https://docs.expo.dev/eas/simulators/how-it-works/builds-and-bundles/#choose-a-build-with-a-matching-fingerprint)

Attach a focused screenshot only when it clarifies a result, using synthetic data and excluding credentials and private information.

A passing run requires the configured bundle identifier, a visible SleepReport heading, and the launched PID still running. Validate the smoke check with two failure cases. A different bundle identifier must be rejected before installation. Stopping the app immediately after genuine heading recognition must make the run fail.

## Pilot and promotion

Run the pilot on a fresh hosted macOS runner using a maintainer-started workflow with a reviewed definition, the exact revision under test, and minimal read permissions. Use a simulator build with synthetic data and keep repository secrets, signing credentials, and production access out of the run. The first hosted pilot uses only the dispatched protected `main` revision for both the build and smoke tooling. Use the local simulator procedure for unmerged PRs. Before adding hosted PR support, isolate the contributor-controlled build from the verifier and transfer only the validated artifact and provenance between them. A persistent self-hosted runner can retain state from a PR and expose it to later jobs. [GitHub guidance on runner security](https://docs.github.com/en/actions/reference/security/secure-use#hardening-for-self-hosted-runners)

Agree on a representative sample, queue and total duration budgets, and an acceptable infrastructure failure or retry rate before the pilot. Record queue, build, and test durations, runner availability, and retries separately. Confirm repeatable baseline passes and both expected failures. A proposal to require the native check must show that it met those criteria and binds each result to the revision tested. Branch protection changes require separate maintainer approval. Linux Quality and the [exact-revision review policy](../security/approval-policy.md) remain in force during the pilot.
