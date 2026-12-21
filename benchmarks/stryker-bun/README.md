# Bun as the Stryker test command

Keep Node as the required runner. Across the three suites, Bun finished 61.5 seconds earlier in the first pair and 41.2 seconds earlier with the order reversed. Both runtimes produced the same status for every mutant, including six timeouts. The pilot flags those timeouts for review even when the Stryker thresholds pass.

## Elapsed seconds on macOS

| Suite        | Node, first pair | Bun, first pair | Node, second pair | Bun, second pair |
| ------------ | ---------------: | --------------: | ----------------: | ---------------: |
| Harness      |           361.23 |          314.14 |            358.10 |           331.09 |
| Night report |            15.39 |            8.54 |             15.56 |             8.68 |
| Review input |            14.87 |            7.33 |             14.98 |             7.64 |
| Total        |           391.49 |          330.00 |            388.64 |           347.41 |

[Node first](results/node-first.json) · [Bun first](results/bun-first.json)

Each cell measures one Stryker CLI invocation from spawn through exit, including instrumentation, dry run, mutant execution and reporting. Totals sum the three sequential jobs, excluding installation, baseline checks and comparison. The first pair ran Node then Bun, the second Bun then Node. The machine was an Apple M4 Pro with 12 cores and 24 GiB running macOS 27.0.1. Two local pairs do not establish a GitHub Actions speedup. Hosted Linux schedules suites in parallel, and this pilot requires the macOS PlistBuddy test to run.

## Outcomes per pass

| Suite        | Baseline tests | Mutants | Killed | Survived | Timed out |
| ------------ | -------------: | ------: | -----: | -------: | --------: |
| Harness      |             49 |     505 |    495 |       10 |         0 |
| Night report |             71 |     344 |    339 |        1 |         4 |
| Review input |             13 |     275 |    267 |        6 |         2 |

The harness includes the review input tests. The suites mutate distinct files. All 1,124 mutants matched by file, source span, operator and replacement across the four runs. Stryker's command runner judges the test process by its exit status. Matching outcomes cannot establish that the same assertions failed.

The four [midnight search](../../src/features/report/ui/night.ts#L89) mutations can prevent the interval from shrinking. Two [JSON scanner](../../scripts/review-input.ts#L40) mutations change increments to decrements. These timeouts occurred in mutated code under both runtimes. Keep timeout results separate from assertion failures when evaluating a switch. Before changing CI, check parity on the hosted platform and measure the critical path including Bun setup.

## Reproduce

From the repository root on macOS with Node 24.24.0, npm 11.21.3 and Bun 1.5.0 on PATH, use the locked dependencies from the pilot revision (base `c3c8ba8`). Run each command separately.

```sh
npm ci --ignore-scripts
node --test benchmarks/stryker-bun/pilot.test.mjs
node benchmarks/stryker-bun/run.mjs
node benchmarks/stryker-bun/run.mjs --bun-first
```

- The preflight compares successful test names with multiplicity and checks the selected Bun files. It requires the complete flat suite without skips. The commands run the original TypeScript files. The existing `process.execPath` fixture subprocesses use the selected runtime.
- Node hosts Stryker 10.1.1 throughout. The pilot reuses the [harness](../../stryker.config.json), [night report](../../scripts/stryker-report.config.mjs) and [review input](../../scripts/stryker-review-input.config.mjs) settings, including four workers and the 85% threshold. Only the Bun test commands and isolated report destinations vary.
- Each pair writes six configurations, six raw reports and a comparison under a fresh `coverage/stryker-bun/run-*/` directory. Only the compact summaries belong in Git. Each issue records the file, start and end line and column, mutator and replacement. A null status means the mutant was missing on that side.
- **Both recorded comparisons exited 1.** All twelve Stryker jobs exited 0. Inspect each `summary.json` for differences, timeouts and errors. A failed baseline, invalid report or missing summary invalidates the run. The pilot is optional and leaves the required checks unchanged.

## GitHub Actions Linux pilot

The [optional workflow](../../.github/workflows/stryker-bun-linux.yml) runs on opening, reopening or updating a same-repository owner PR from `codex/stryker-bun-linux` to `main` that touches the pilot, its workflow or integration test. Drafts qualify. The two jobs check out the PR head with read-only permissions and no persisted credential. Each has a 30-minute limit. The required CI workflow and its thresholds stay unchanged.

- The harness runs on one Ubuntu 24.04 x64 runner. The night report followed by review input runs on another. Each runner runs both commands sequentially, Node first on odd attempts and Bun first on even attempts. Re-run **all jobs** in the pilot workflow to reverse the order. The summary rejects partial reruns that mix attempts.
- Each job measures setup-node and `npm ci --ignore-scripts --no-audit` once. Both variants pay that cost because Node hosts Stryker throughout. Bun also pays for downloading, checking the pinned SHA-256, extracting and checking the version of [Bun 1.5.0](https://github.com/oven-sh/bun/releases/tag/bun-v1.5.0). The pilot uses the official Linux x64 archive and leaves npm and the application lockfile in place.
- The summary takes the larger of the two group totals **for each runtime**. This estimates the parallel mutation phase on the measured runners. It excludes queueing, checkout, pilot tests, preflight, comparison and the independent verification job. Read the two job summaries for setup costs, versions, individual suite times and mutation outcomes. Repeat on the same head before drawing conclusions about runner variability.
- Linux requires 48 passing harness cases and the single named PlistBuddy skip under both commands. The other suites require 71 and 13 passes with no skips. All three require matching mutation identities and outcomes, the expected inventory sizes and exactly the six previously observed paired timeouts in [the reference](results/node-first.json). A missing or changed timeout also needs investigation. The pilot lists these separately, excludes them from kills and withholds the comparison on any unexpected difference or job failure. The original macOS CLI retains its stricter exit code for any timeout.
