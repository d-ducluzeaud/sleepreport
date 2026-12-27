# Development workflow

Use Node.js 24 and run:

```sh
npm ci --ignore-scripts
npm run verify
npm run verify:expo
```

`npm run verify` runs `npm run verify:code` followed by mutation tests. `npm run verify:code` runs Oxfmt, Oxlint, strict TypeScript, architecture checks, Knip, unit and integration tests with coverage, and synthetic medical fixture validation. Run `npm run format` to apply formatting. Follow the [mobile architecture](architecture.md) and the [official Expo skills](expo-skills.md) for Expo-specific work.

## Expo checks

After installation, run `npm run verify:expo` in a POSIX environment. It sets `CI=1`, `EXPO_OFFLINE=1` and `EXPO_NO_TELEMETRY=1` only for this check. The installed Expo CLI runs `expo install --check` against the compatibility ranges bundled with the locked SDK. A mismatch stops the command without prompting to change dependencies. On success, `npm run expo:export` exports iOS, Android and web. Either failure blocks **Verification** and therefore **Quality** on PRs into `main` and pushes to `main`.

The bundled ranges cover known packages and can lag upstream recommendations. Offline validation also omits Doctor's project checks and live service queries. Run `npm run expo:doctor` separately with network access and `EXPO_OFFLINE` unset, especially when reviewing grouped Expo patches. Use the lockfile-pinned CLI and Doctor throughout. Follow the [daily workflow and triage instructions](github-settings.md#expo-doctor) for failures.

## Type-aware linting

`npm run lint` runs the repository-wide syntax checks, then `npm run lint:typed`. Both treat warnings as failures. The typed pass checks for unhandled promises (including discarded `void` expressions), non-Error rejections, promises in synchronous callbacks, unsafe assignments, calls, arguments, property access and returns, and incomplete switches over unions.

[Oxlint discovers projects by filename](https://oxc.rs/docs/guide/usage/linter/cli#basic-configuration). The root `tsconfig.json` covers Expo source and `test/app`. The `tsconfig.json` files in `scripts` and `test/integration` extend `tsconfig.harness.json` so [typed lint](https://oxc.rs/docs/guide/usage/linter/type-aware) resolves Node types there. Run `node --test test/integration/typed-lint.test.ts` to check diagnostics in all four directories. If you add a directory, check project assignment with `OXC_LOG=debug npm run lint:typed`.

The lockfile pins the development-only `oxlint-tsgolint` backend and its native packages. Typed lint and `npm run typecheck` run separately. The latter uses the pinned TypeScript 7.1 compiler for both projects. Root-level `knip.config.ts` remains under syntax lint and strict harness compilation because the nearest project is Expo and excludes it.

The floating-promise rule recognizes `test` from `node:test` because the runner tracks top-level registrations. The same match can include subtests. Always await or return `t.test(...)` so a parent cannot finish before its children.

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

The Release bundle runs without Metro or Apple developer credentials. At default text size in portrait the smoke check installs the app, launches it, then looks for both `SleepReport` in the upper left and `Sommeil enregistré` below the duration in the same screenshot. It checks the bundle and launched process, tries up to 15 screenshots and removes them on exit. Record the commit, runtime and result in the draft PR.

Vision uses `.accurate` with French and English recognition and language correction disabled. Each region needs an exact top candidate at least 1.4% of the full image height. A miss allows a fresh screenshot. A tool or image error stops the check without logging recognized content. Run `node --test test/integration/ios-simulator-heading.test.ts` on macOS for generated light and dark examples, the former placeholder, loading, wrong case, misplaced, tiny and incorrect labels and invalid input. This suite runs in `npm run verify` on macOS and skips elsewhere.

## Local Minuit journey

Use the installed Release build above on a dedicated iPhone 16 Pro or SE (3rd generation) in portrait at default text size. The standalone [XCTest suite](../test/ios/MinuitJourney.swift) opens the app by bundle ID, checks the synthetic totals, walks all 23 periods and tests list, chart and back navigation. The test opens the first wake episode from the summary chart and taps four points either side of its centre in the detail chart. It selects the seventh period between taps to detect missed touches. The main action must fit on the first screen at default text size. Returning from a list selection must require no scrolling at either text size. Generate the disposable test project with the Ruby environment used by CocoaPods (`xcodeproj` gem).

```sh
JOURNEY="$(mktemp -d)"
cp test/ios/MinuitJourney.swift test/ios/project.rb "$JOURNEY/"
(
  set -eu
  cd "$JOURNEY"
  ruby project.rb
  run_journey() {
    xcodebuild test -project Journey.xcodeproj -scheme Journey \
      -destination "id=$IOS_SIMULATOR_UUID" -derivedDataPath "$JOURNEY/build" \
      CODE_SIGNING_ALLOWED=NO -parallel-testing-enabled NO \
      -only-testing:"Journey/MinuitJourney/$1" -resultBundlePath "$1.xcresult"
    xcrun xcresulttool export attachments --path "$1.xcresult" --output-path "$1"
  }
  run_journey testReport
  run_journey testTrends
  run_journey testInsights
  trap 'xcrun simctl ui "$IOS_SIMULATOR_UUID" content_size large' EXIT
  xcrun simctl ui "$IOS_SIMULATOR_UUID" content_size accessibility-large
  run_journey testLargeText
  run_journey testLargeTrends
)
```

Inspect the named PNG attachments under `$JOURNEY` for clipping, contrast, status bar overlap and provenance. Share only reviewed synthetic app captures. Keep the result bundles, logs and smoke screenshots private. The large-text run exercises scrolling, selection and return. Verify spoken VoiceOver output separately on a device.

## Manual iOS simulator pilot

Dispatch `iOS Simulator Pilot` from protected `main` after the workflow is present on the default branch. A maintainer with repository write access can run the exact commit selected by the dispatch.

```sh
gh workflow run ios-simulator-pilot.yml --ref main
```

The hosted pilot uses a single checkout of the exact protected-main commit for the workflow, build and smoke tooling. It accepts no PR, SHA or artifact input. If the GitHub runner condition rejects the source, the guard runs on Ubuntu. GitHub compares strings case-insensitively when selecting the runner. The Bash guard checks the repository and protected ref case-sensitively and verifies the exact SHA before checkout on either runner. Review unmerged iOS changes with the local procedure above. A hosted mode for unmerged code would need separate execution environments for building and verification, with only a validated artifact and its provenance crossing that boundary. [ADR 0003](adr/0003-ios-simulator-verification.md) · [Manual workflow dispatch](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)

The pilot rejects a wrong bundle before building, then builds and archives one Release app. It compiles the Vision helper once and runs the same smoke script twice on the dedicated simulator using the same extracted archive.

1. The ordinary check must recognize the heading and confirm the launched PID belongs to the configured app.
2. The controlled exit reinstalls and launches the app. After Vision recognizes the heading in a fresh screenshot, the script verifies the new launch's PID and bundle, then runs `simctl terminate` for that bundle only. It repeats the ordinary final process check, allowing up to ten 100 ms retries while that PID is still running.
3. The pilot accepts only the expected process loss (smoke exit 42 and a matching new private marker). A missed heading, failed command, invalid or unavailable process list, replacement process, still-live app or unexpected success fails the pilot. The check observes the process list at that moment. It cannot prove the app stays stopped.

For local validation of both cases, use a fresh, clean, disposable checkout of the exact candidate with the prerequisites above and `jq`. Run the following from that checkout before installing dependencies. Set `BASE_SHA` to the full PR base SHA and replace `15` with the PR number under test. The run ID and attempt below are local placeholders. Label the result as local evidence in the draft PR.

```sh
candidate="$(git rev-parse HEAD)"
summary="$(mktemp)"
PILOT_PR_NUMBER=15 PILOT_BASE_SHA="${BASE_SHA:?Set the full PR base SHA}" GITHUB_SHA="$candidate" \
  GITHUB_RUN_ID=1 GITHUB_RUN_ATTEMPT=1 GITHUB_STEP_SUMMARY="$summary" \
  bash scripts/ios-simulator-pilot.sh "$PWD" "$candidate"
```

Record the exact base and candidate, simulator, toolchain, digests and separate timings for Vision compilation, positive smoke and controlled exit. Check the final result after cleanup. The pilot removes the simulator and private temporary files and reports failed stages without replaying raw logs, even locally. Reproduce a failing command privately to diagnose it. Keep screenshots, process listings and tool output off GitHub.

Reruns use the original dispatch SHA. Dispatch again to test the current `main`. Build dependencies and the verifier share the hosted runner, so use the result as advisory pilot evidence. Keep the pilot out of required checks and independent-review enforcement. [GitHub reruns](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs)

### Diagnosing a slow build

The pilot builds Release for the dedicated simulator's active architecture only (`ONLY_ACTIVE_ARCH=YES`). It keeps DWARF debug information and skips the separate dSYM bundle (`DEBUG_INFORMATION_FORMAT=dwarf`). Use these overrides only for this simulator check. Keep distribution builds and their symbol files unchanged. [Xcode build settings](https://developer.apple.com/documentation/xcode/build-settings-reference)

Read the stage start and finish times in the job log if cancellation prevents the summary from being published. During Xcode, the pilot reports elapsed time and cumulative counts of compile, link and script messages every minute and at the end of the stream. Counts are approximate. A single long operation can leave them unchanged. Use the exit status and smoke assertions to determine success. Keep raw build logs and screenshots off GitHub.

### Local pilot evidence

The local pilot passed on iPhone 16 Pro with iOS 18.6, Xcode 27.2 and CocoaPods 1.17.0. It built the protected-main baseline `3356010abd9b0580b887b667a5c82f10786aa464a8b49e786707799f3a9df17c` with the native driver from draft `de9fd6e27ace52ca99db7812bc761dd08f7719cac45b316cd707f14a548a1cdd`. This historical run predates the simulator-specific build settings and timing diagnostics. The wrong-bundle regression passed before Xcode, and the fresh Release archive installed and passed the title and live PID checks. The local run took 453 s, including 288 s building and 46 s for the smoke check. The installed archive SHA-256 was `af475e56a5ccd921609c5602cce901b1818815f7a8ee57410dab4cf1fa769ffc`.

### Hosted pilot measurements

The maintainer agreed to the [sample and budgets in PR #6](https://github.com/d-ducluzeaud/sleepreport/pull/6) before the first hosted dispatch. The sample is the first baseline and two representative protected `main` revisions after merging changes to iOS build configuration and startup or the home route. The budgets are up to 5 minutes waiting for macOS, up to 25 minutes total per run, and at most one infrastructure retry across the three planned runs. Count rejected dispatches and negative smoke cases separately. These budgets guide evaluation of the advisory pilot.

**Keep the pilot advisory.** The three protected `main` dispatches on 13–14 December 2026 yielded two passes on different revisions. The baseline exceeded the total budget, and one attempt failed to acquire a runner.

| Run / attempt                                                                                      | Outcome                                       | macOS wait | Xcode                 | Smoke         | Total       |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------- | ---------- | --------------------- | ------------- | ----------- |
| [49172981571 / 1](https://github.com/d-ducluzeaud/sleepreport/actions/runs/49172981571/attempts/1) | Baseline cancelled at the 30-minute job limit | 4 s        | 22 min 13 s (partial) | Never reached | 31 min 11 s |
| [49180080545 / 1](https://github.com/d-ducluzeaud/sleepreport/actions/runs/49180080545/attempts/1) | Passed with simulator build overrides         | 4 s        | 14 min 11 s           | 59 s          | 22 min 38 s |
| [49246950433 / 1](https://github.com/d-ducluzeaud/sleepreport/actions/runs/49246950433/attempts/1) | Infrastructure failure                        | No runner  | Never started         | Never started | 15 min 03 s |
| [49246950433 / 2](https://github.com/d-ducluzeaud/sleepreport/actions/runs/49246950433/attempts/2) | Retry passed with expanded diagnostics        | 5 s        | 13 min 43 s           | 51 s          | 23 min 53 s |

Each dispatch pinned the workflow, build and smoke check to the same revision. The baseline reached Xcode 8 min 04 s after dispatch. It was still compiling when the job timed out.

- 49172981571 — `a87efc48c04b504496260df7cdb2c0c4de4286b5e0d091311a159bdc6f38e70a`
- 49180080545 — `9b8eb455c3ee320023cb45260e45dea0294c59488a6ef628e236d91e39d24b96`
- 49246950433 (both attempts) — `ac32600023efd22b7d4b28f5e6f958815bf7d216260d9e4772af0d477e5d453c`

All three acquired runners started within budget. Both passes finished within 25 minutes. For 49246950433/1, GitHub [reported a runner acquisition failure](https://github.com/d-ducluzeaud/sleepreport/actions/runs/49246950433/job/151507167938). The nominal job start gives no measurable queue time. The attempt ended without a runner after more than the entire five-minute wait budget. The retry used the single infrastructure retry allowance. Its timings start at the attempt’s `startedAt` (09:00:22 UTC), with job start at 09:00:27 and completion at 09:24:15.

All acquired runners used `macos-26-arm64` image `20261207.0551.1`, macOS 26.7.3 and Node.js 24.23.0. The first successful run logged stage timings, but its step summary was unavailable through the check API and public page. The earlier logs do not establish the full toolchain and archive provenance. The cancelled build never reached archiving. The following details are from 49246950433/2 alone.

- Xcode 26.6 (17F113), CocoaPods 1.17.0, iPhone 17 Pro on iOS 26.5, bundle `com.dducluzeaud.sleepreport`
- Install archive SHA-256 `875739095cbd1d2f138ff07bdfc8c3774a966d9e6cc85de55a9a7a6122bfcf30`
- Generated Podfile.lock SHA-256 `2b312c9cf6b231487aa8c5eedc289fee566aec127b93fed1e1fc76401271683c`

Both passes rejected the unrelated bundle before Xcode, installed the archived app, recognized the heading and verified the live PID. The controlled exit after heading recognition still has only local evidence.

Before proposing promotion under [ADR 0003](adr/0003-ios-simulator-verification.md), demonstrate repeatable passes on one baseline SHA and confirm the controlled exit fails on a hosted runner. Complete the representative sample and show that it meets all three budgets. The simulator build overrides changed pilot build settings. The later diagnostics did not exercise a startup or home-route change, and the retry yielded only one pass on that SHA. Bind each result to the tested revision and obtain separate maintainer approval for any branch protection change.

### Read the evidence for one attempt

For a completed run, set `RUN_ID` and `ATTEMPT` to the numbers in the run's attempt URL. Inspect that same attempt in both commands.

```sh
repo=d-ducluzeaud/sleepreport
gh run view "$RUN_ID" -R "$repo" --attempt "$ATTEMPT" \
  --json workflowName,event,headBranch,headSha,attempt,status,conclusion,createdAt,startedAt,updatedAt,jobs
gh run view "$RUN_ID" -R "$repo" --attempt "$ATTEMPT" --log |
  grep -E 'Pilot: |Starting: |Finished: |Failed: |Xcode progress'
```

Check for a manual `iOS Simulator Pilot` run on `main`. Match its full head SHA, run ID and attempt to the log. Record the runner, tool versions, simulator, iOS version, bundle identifier and both SHA-256 digests. The archive digest identifies the install input. The Podfile.lock digest identifies the generated native dependency lockfile. Treat missing or unavailable fields as gaps in the record. A cancelled job may contain only the stages reached before cancellation.

Use GitHub's conclusion for the outcome. Log lines and the step summary are diagnostics from the same runner, never independent review or merge evidence. For an initial dispatch, measure the wait from run creation to job start and total time from dispatch to completion, including cleanup. For a rerun, use the selected attempt's start time instead of the original creation time. The driver's elapsed time excludes runner wait and workflow setup.

## TypeScript 7.1

`npm run typecheck` checks the harness and Expo app without emitting files. Both checks run in **Verification** and must pass for **Quality**. The root lockfile pins the compiler and its platform binaries. Install with `npm ci --ignore-scripts` and keep optional dependencies enabled.

Expo SDK 58 expects `typescript ~6.0.3` in its online version check. Keep that package for Expo and tools that import `typescript`, including dependency-cruiser. The `typescript7` npm alias installs TypeScript 7.1.2 alongside it. Use `npm run tsc7 -- --version` to check the required compiler. A bare `tsc` can resolve to TypeScript 6. Remove the alias once Expo accepts 7.1 and both the online check and Expo Doctor pass with a single compiler.

TypeScript 7.0.2 previously allowed dependency-cruiser to report success with zero modules. Version 18.9.1 of dependency-cruiser supports the [TypeScript 7.1 API](https://github.com/sverweij/dependency-cruiser/blob/main/doc/faq.md). Check discovery and forbidden imports together when updating the compiler.

```sh
npm run typecheck
npm run architecture:check
node --test test/integration/typescript7.test.ts test/integration/architecture.test.ts
```

Review Dependabot updates to the compiler and platform packages together. Confirm that iOS, Android and web scans include TypeScript and TSX modules. Run `npm run verify` and `npm run verify:expo` before requesting owner review.

## Test coverage and mutation

`npm run test:coverage` checks the app with Jest and the critical Node modules with Node's test runner. The app gate requires 90% for each of lines, statements, branches and functions. The Node gate requires 98% of lines, 95% of branches and 100% of functions across the fixture validator, review policy, and Fixer patch staging. The reports describe these scopes; operating the full review controller and exercising native device behavior require separate validation.

`npm run verify` runs `npm run test:mutation` after code verification. Locally, the mutation command runs two groups in order and stops at the first failed suite.

1. `npm run test:mutation:harness` tests Fixer patch staging, review policy and fixture validation.
2. `npm run test:mutation:report-review-input` tests the report model and presentation, then runs a separate suite for review input. The report suite runs the same interval cases as Jest directly in Node.

Each Stryker suite must pass its baseline tests and score at least 85%. Check `mutation.json`, `report.json` and `review-input.json` under `coverage/mutation/` for surviving mutants. Expand the configured scope and runner as new critical decisions are introduced. A surviving mutation that changes a security or medical validation decision needs a regression test before merge.

CI runs seven jobs in parallel, each with a ten-minute timeout.

- **Verification** runs `npm run verify:code`, `npm run verify:expo`, the Expo skills check and actionlint.
- **Dependency audit** runs npm audit at the high threshold. **Secret scan** checks the working tree and commits with Gitleaks.
- **Mutation tests (harness-fixer-patch)**, **Mutation tests (harness-review-policy)** and **Mutation tests (harness-validate-fixtures)** each mutate one file and run the full harness baseline. Each file must score at least 85%. To reproduce a job, run `npm run test:mutation:harness -- --mutate scripts/fixer-patch.ts` with the corresponding filename. Save `mutation.json` before running the next job in the same checkout.
- **Mutation tests (report-review-input)** runs the same two suites as the local command.

The required **Quality** check reads all seven results separately. Only seven explicit `success` results pass. A missing or invalid result, failure, timeout, skip or cancellation blocks the check. Inspect the individual jobs and retain separate evidence for the audit and scan during the [manual rollout](github-settings.md).

When adding a harness file, update the local Stryker scope, CI jobs, Quality dependencies and [workflow tests](../test/integration/ci-workflow.test.ts) together. Compare elapsed time through Quality and total runner minutes with `main`. Separate installs and repeated baselines can increase runner time even when parallel jobs shorten the wait.

## Start from a GitHub issue

1. Start a fresh Codex session with the Planner skill and the originating issue. Record acceptance criteria and approval classification with the issue. Write an ADR when an architectural decision needs one.
2. Start a separate Codex session with the Developer skill and the requirements. Use a dedicated checkout on a `codex/*` branch. Implement, verify and open a draft PR using the template.
3. On the dedicated review host, start the controller from a trusted checkout of the harness on `main`.

```sh
npm run review:pr -- --exclusive-draft-control --trusted-ci-evidence <trusted-evidence.json> <PR-number> <issue-number>
```

For a PR that originated outside GitHub, save the original acceptance criteria to a local Markdown file and run `npm run review:pr -- --exclusive-draft-control --trusted-ci-evidence <trusted-evidence.json> <PR-number> --requirements-file <file>`. The controller binds that run to the file contents.

The controller accepts open draft, same-repository `codex/*` PRs against `main`. It waits up to 30 minutes per iteration for **Quality**, **Dependency audit**, **Secret scan**, and any other configured required CI checks, apart from the review evidence job. Fork PRs and failed CI go to maintainer triage. The Independent Reviewer reads the issue, complete diff, surrounding code, and GitHub check results in a new read-only Codex session. Each submitted report records the full base and head commit IDs, verdict, and findings.

Before starting a run that could publish a correction, secure explicit prior authorization for each push. Merge delegation never covers a push or branch update. Actionable blockers on an eligible change trigger a fresh Fixer session. The controller checks that the correction is a child of the reviewed commit, protects the update with the expected remote head, waits for CI and starts a fresh independent review. It persists each attempt before invoking the Fixer and permits at most three attempts, including failed attempts. A successful third correction still receives review. CI failure, concurrent branch movement, protected changes with blockers, and security findings route to a maintainer.

Use one controller host per repository. The per-PR lock and run ledger live under `~/.local/state/sleepreport-review/`. A failed run can resume with the same requirements contents, base, and head. An edited issue, edited requirements file or legacy ledger requires maintainer reconciliation while preserving the attempt count. For a stale lock, first verify the original process has exited. A new base or external push requires a maintainer to reconcile the ledger against GitHub and preserve the correction count. Keep the escalation details with the PR.

## Evidence and handoff

For each PR, record the test commands and results for the current revision, including relevant unit, integration and smoke tests. Link the CI runs and explain any skipped or blocked check. If a change affects visible behavior or an image makes the result easier to verify, attach focused screenshots to the PR and name the platform or simulator. Include before and after views when the comparison matters. Capture only synthetic data and exclude credentials, personal information and production content. Keep screenshots alongside test results.

The controller submits a GitHub review with the `COMMENT` event. The advisory evidence workflow checks the reporter account ID and review commit against the PR. Maintainers verify the linked report in a trusted context before approval. The [approval policy](security/approval-policy.md) defines when the solo owner's ordered delegation covers a low-risk PR and when the owner must authorize the exact revision. A clean `COMMENT` can still require a human decision and never counts as formal approval. With multiple maintainers, obtain formal GitHub approval when required. Resolve review conversations after confirming their findings were addressed. See the [GitHub configuration](github-settings.md) for activation and the [threat model](security/threat-model.md) for the review-host boundary.

The operator who starts the controller has exclusive control of PR state for that run. Use the acknowledgement flag only after coordinating with other maintainers and automations. Before marking a PR ready, stop the controller and confirm it is idle. If exclusive control is unavailable, the maintainer performs publication and corrections after their own exact-head checks. GitHub evaluates the draft read and subsequent write as separate operations.

Provide CI evidence from a trusted path outside the candidate checkout. A maintainer records successful checks run with independently vetted definitions in a credential-free environment. The JSON file contains `head`, `base`, `requirements` (the canonical key), and a `checks` object with verification details for `Quality`, `Dependency audit`, and `Secret scan`. The controller re-reads this file before publishing. Each correction needs independently vetted evidence for its new commit. If the file has yet to be updated, the controller stops and a maintainer can resume on the same ledger after supplying it. The PR's own CI jobs are advisory.

The Fixer receives separate original and editable source exports without Git metadata. The controller applies the returned patch to a temporary index, checks affected paths and file modes, then adopts the validated index and publishes only from its private checkout.
