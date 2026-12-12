# Stage iOS simulator verification before requiring it in CI

Status: Proposed

Linux CI checks the Expo bundles, types, architecture, and tests. An iOS simulator adds evidence that the built app installs, launches, and renders its home screen. Use the local simulator smoke check proposed in PR #3 as the first source of that evidence. Pilot an on-demand GitHub-hosted macOS job as an advisory check. A required native check would make macOS runner availability and test reliability conditions for merging, so consider it only after evaluating the pilot. [Local smoke check proposal](https://github.com/d-ducluzeaud/sleepreport/pull/3) · [GitHub-hosted runner reference](https://docs.github.com/en/actions/reference/runners/github-hosted-runners#standard-github-hosted-runners-for-public-repositories)

## Evidence

Run the smoke check for changes that can affect iOS installation, native configuration, startup, the home route, or the smoke script itself. Record the PR base and head SHAs, build revision, app identifier, simulator model and OS, Xcode version, and result. Reuse a simulator Release build only when the effective build inputs and embedded JavaScript match the revision under test. Attach a focused screenshot only when it clarifies a result, using synthetic data and excluding credentials and private information. [Expo guidance on builds and bundles](https://docs.expo.dev/eas/simulators/how-it-works/builds-and-bundles/#choose-a-build-with-a-matching-fingerprint)

A passing run requires the configured bundle identifier, a visible SleepReport heading, and the launched PID still running. Validate the smoke check with two failure cases. A different bundle identifier must be rejected before installation. Stopping the app immediately after genuine heading recognition must make the run fail.

## Pilot and promotion

Run the pilot on a fresh hosted macOS runner using a maintainer-started workflow with a reviewed definition, the exact revision under test, and minimal read permissions. Use a simulator build with synthetic data and keep repository secrets, signing credentials, and production access out of the run. Execute contributor PR code only in an isolated environment. A persistent self-hosted runner can retain state from a PR and expose it to later jobs. [GitHub guidance on runner security](https://docs.github.com/en/actions/reference/security/secure-use#hardening-for-self-hosted-runners)

Agree on a representative sample, queue and total duration budgets, and an acceptable infrastructure failure or retry rate before the pilot. Record queue, build, and test durations, runner availability, and retries separately. Confirm repeatable baseline passes and both expected failures. A proposal to require the native check must show that it met those criteria and binds each result to the revision tested. Branch protection changes require separate maintainer approval. Linux Quality and the [exact-revision review policy](../security/approval-policy.md) remain in force during the pilot.
