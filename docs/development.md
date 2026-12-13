# Development workflow

Use Node.js 24 and run:

```sh
npm ci --ignore-scripts
npm run verify
npm run verify:expo
```

`npm run verify` runs `npm run verify:code` followed by mutation tests. `npm run verify:code` runs Oxfmt, Oxlint, strict TypeScript, architecture checks, Knip, unit and integration tests with coverage, and synthetic medical fixture validation. `npm run verify:expo` runs Expo Doctor and exports the iOS, Android and web bundles. Run `npm run format` to apply formatting. Follow the [mobile architecture](architecture.md) and the [official Expo skills](expo-skills.md) for Expo-specific work.

## iOS simulator smoke test

Run this check on macOS with Xcode, an iOS Simulator runtime, CocoaPods and Node.js 24. Build from the commit under test in a disposable checkout because Expo prebuild generates native files and can update package metadata. Use a dedicated booted iPhone simulator with synthetic data only. Copy its UUID from `xcrun simctl list devices booted`.

```sh
npm ci --ignore-scripts
./node_modules/.bin/expo prebuild --platform ios --no-install --template ./node_modules/expo/template.tgz
pod install --project-directory=ios

IOS_SIMULATOR_UUID='<UUID of the dedicated booted iPhone simulator>'
IOS_SMOKE_BUILD="$(mktemp -d)"
xcodebuild -workspace ios/SleepReport.xcworkspace -scheme SleepReport \
  -configuration Release -destination "id=$IOS_SIMULATOR_UUID" \
  -derivedDataPath "$IOS_SMOKE_BUILD" CODE_SIGNING_ALLOWED=NO build
bash scripts/ios-simulator-smoke.sh "$IOS_SIMULATOR_UUID" \
  "$IOS_SMOKE_BUILD/Build/Products/Release-iphonesimulator/SleepReport.app"
```

The simulator Release build includes the JavaScript bundle and runs without Metro or Apple developer credentials. The smoke check installs the app, launches it, and uses Apple Vision to check for the visible `SleepReport` heading on the home screen, then verifies that the launched app process is still running. It checks up to 15 screenshots, removes them on exit, and exits nonzero if the heading never appears or a tool fails. Record the commit, simulator runtime and result in the draft PR.

## Manual iOS simulator pilot

Dispatch `iOS Simulator Pilot` from protected `main` after the workflow is present on the default branch. A maintainer with repository write access can run the exact dispatched `main` commit as a baseline or supply both inputs for an open pull request from this repository targeting `main`.

```sh
gh workflow run ios-simulator-pilot.yml --ref main

# Replace the PR number and SHA with the exact candidate you want to test.
gh workflow run ios-simulator-pilot.yml --ref main \
  -f pull_request=123 -f expected_head='<full PR head SHA>'
```

The preflight resolves and records the exact head and base before the macOS job checks out the source. It rejects a stale head, a fork, an incomplete input pair, or an unexpected dispatch ref. The hosted runner uses a dedicated simulator and builds a fresh Release bundle from the selected commit. It also runs the wrong-bundle regression and installs the archived app whose SHA-256 digest it records. The local PR #3 validation also confirmed that stopping the app immediately after genuine heading recognition made the smoke check fail. Repeat this controlled exit on the pilot before proposing a required check. [Local smoke review](https://github.com/d-ducluzeaud/sleepreport/pull/3#pullrequestreview-6316229663)

Use **Re-run all jobs** to repeat the preflight for the same dispatch, or dispatch again with the current exact SHA. A retry that reuses preflight from a previous attempt fails on Ubuntu before reserving macOS. A new dispatch is required to select a different revision. [GitHub reruns](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs)

Use the Actions run link in the PR as advisory evidence. The run is associated with its dispatch ref and records the candidate SHAs separately. Keep the pilot out of required checks and independent-review enforcement. Candidate code runs in the isolated hosted job and can influence its own output. Treat the results as pilot measurements. [ADR 0003](adr/0003-ios-simulator-verification.md) · [Manual workflow dispatch](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)

Record the runner image, Xcode, CocoaPods, simulator, artifact digest and build and test durations from the summary. Use the job timestamps to record time waiting for the macOS job after preflight and use the run attempt number to track retries. Collect representative results and agree a reliability and duration budget before proposing a required check.

## Test coverage and mutation

`npm run test:coverage` checks the app with Jest and the critical Node modules with Node's test runner. The app gate requires 90% for each of lines, statements, branches and functions. The Node gate requires 98% of lines, 95% of branches and 100% of functions across the fixture validator, review policy, Fixer patch staging, and iOS pilot revision selector. The reports describe these scopes; operating the full review controller and exercising native device behavior require separate validation.

`npm run test:mutation` runs Stryker against those critical Node modules. The baseline tests must pass and the mutation score must be at least 85%. Check `coverage/mutation/mutation.json` for surviving mutants. Expand the configured scope and runner as new critical decisions are introduced. A surviving mutation that changes a security or medical validation decision needs a regression test before merge.

CI runs **Verification** and **Mutation tests** in parallel. **Verification** runs `npm run verify:code`, `npm run verify:expo`, the Expo skills check, and actionlint. **Mutation tests** runs `npm run test:mutation`. The required **Quality** check passes only when both jobs succeed. **Dependency audit** and **Secret scan** run independently and require separate evidence during the [manual rollout](github-settings.md).

## Start from a GitHub issue

1. Start a fresh Codex session with the Planner skill and the originating issue. Record acceptance criteria and approval classification with the issue. Write an ADR when an architectural decision needs one.
2. Start a separate Codex session with the Developer skill and the requirements. Use a dedicated checkout on a `codex/*` branch. Implement, verify and open a draft PR using the template.
3. On the dedicated review host, start the controller from a trusted checkout of the harness on `main`.

```sh
npm run review:pr -- --exclusive-draft-control --trusted-ci-evidence <trusted-evidence.json> <PR-number> <issue-number>
```

For a PR that originated outside GitHub, save the original acceptance criteria to a local Markdown file and run `npm run review:pr -- --exclusive-draft-control --trusted-ci-evidence <trusted-evidence.json> <PR-number> --requirements-file <file>`. The controller binds that run to the file contents.

The controller accepts open draft, same-repository `codex/*` PRs against `main`. It waits up to 30 minutes per iteration for **Quality**, **Dependency audit**, **Secret scan**, and any other configured required CI checks, apart from the review evidence job. Fork PRs and failed CI go to maintainer triage. The Independent Reviewer reads the issue, complete diff, surrounding code, and GitHub check results in a new read-only Codex session. Each submitted report records the full base and head commit IDs, verdict, and findings.

Actionable blockers on an eligible change trigger a fresh Fixer session. The controller checks that the correction is a child of the reviewed commit, protects the update with the expected remote head, waits for CI and starts a fresh independent review. It persists each attempt before invoking the Fixer and permits at most three attempts, including failed attempts. A successful third correction still receives review. CI failure, concurrent branch movement, protected changes with blockers, and security findings route to a maintainer.

Use one controller host per repository. The per-PR lock and run ledger live under `~/.local/state/sleepreport-review/`. A failed run can resume with the same requirements contents, base, and head. An edited issue, edited requirements file or legacy ledger requires maintainer reconciliation while preserving the attempt count. For a stale lock, first verify the original process has exited. A new base or external push requires a maintainer to reconcile the ledger against GitHub and preserve the correction count. Keep the escalation details with the PR.

## Evidence and handoff

For each PR, record the test commands and results for the current revision, including relevant unit, integration and smoke tests. Link the CI runs and explain any skipped or blocked check. If a change affects visible behavior or an image makes the result easier to verify, attach focused screenshots to the PR and name the platform or simulator. Include before and after views when the comparison matters. Capture only synthetic data and exclude credentials, personal information and production content. Keep screenshots alongside test results.

The controller submits a GitHub review with the `COMMENT` event. The advisory evidence workflow checks the reporter account ID and review commit against the PR. Maintainers verify the linked report in a trusted context before approval. The solo owner authorizes a merge in the active session for the exact revision. With multiple maintainers, obtain formal GitHub approval when required. Resolve review conversations after confirming their findings were addressed. See the [GitHub configuration](github-settings.md) for activation and the [threat model](security/threat-model.md) for the review-host boundary.

The operator who starts the controller has exclusive control of PR state for that run. Use the acknowledgement flag only after coordinating with other maintainers and automations. Before marking a PR ready, stop the controller and confirm it is idle. If exclusive control is unavailable, the maintainer performs publication and corrections after their own exact-head checks. GitHub evaluates the draft read and subsequent write as separate operations.

Provide CI evidence from a trusted path outside the candidate checkout. A maintainer records successful checks run with independently vetted definitions in a credential-free environment. The JSON file contains `head`, `base`, `requirements` (the canonical key), and a `checks` object with verification details for `Quality`, `Dependency audit`, and `Secret scan`. The controller re-reads this file before publishing. Each correction needs independently vetted evidence for its new commit. If the file has yet to be updated, the controller stops and a maintainer can resume on the same ledger after supplying it. The PR's own CI jobs are advisory.

The Fixer receives separate original and editable source exports without Git metadata. The controller applies the returned patch to a temporary index, checks affected paths and file modes, then adopts the validated index and publishes only from its private checkout.
