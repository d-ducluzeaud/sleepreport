# Sleep report test runners

Bun finished the 71 cases fastest on both platforms. Compared with node:test it saved about 40 ms on macOS and 28 ms on Linux per invocation. Keep node:test for the report mutation suite and Jest for Expo. A new runtime would need to save time across the full pipeline, including installation and Stryker. This experiment measured one file.

## Measurements

Median (minimum–maximum) across ten fresh processes per runner after one warm-up. Compare rows within a platform. Linux ran in a local VM on the same Mac. These numbers do not predict GitHub Actions latency.

| Platform | Runner    |        Startup (ms) |   Callbacks (ms) |          Total (ms) |           RSS (MiB) |
| -------- | --------- | ------------------: | ---------------: | ------------------: | ------------------: |
| macOS    | Bun       |      9.9 (9.3–10.9) |    8.2 (7.7–9.0) |    19.5 (18.3–20.9) |    13.4 (13.4–14.0) |
| macOS    | node:test |    38.9 (36.1–42.0) | 15.9 (15.5–17.3) |    59.4 (56.5–64.4) |    27.9 (27.7–28.2) |
| macOS    | Jest      | 130.3 (124.7–149.3) | 19.7 (19.0–23.4) | 191.6 (186.7–206.7) |    56.8 (56.2–57.2) |
| macOS    | Vitest    | 172.4 (169.2–215.1) | 15.0 (14.7–16.7) | 196.8 (193.5–242.1) |    90.2 (89.3–91.7) |
| Linux    | Bun       |       4.0 (3.7–4.7) |    3.7 (3.2–4.3) |      8.2 (7.4–14.4) |    28.3 (26.5–28.9) |
| Linux    | node:test |    18.3 (17.1–25.3) | 14.0 (13.7–18.3) |    36.0 (34.8–48.5) |    66.5 (66.4–66.7) |
| Linux    | Jest      |  100.5 (96.4–120.9) | 17.2 (16.8–21.9) | 166.6 (161.0–177.5) | 104.8 (104.0–105.4) |
| Linux    | Vitest    | 148.8 (144.0–175.9) | 14.2 (13.4–17.7) | 171.8 (166.3–201.4) | 143.4 (141.8–145.3) |

[macOS samples](results/macos.json) · [Linux samples](results/linux.json)

Vitest and Jest had overlapping total times on each platform. Most of the difference between Vitest and Bun came before the first callback. Vitest runs on Node in a single worker thread here. Bun changes both the runner and the runtime. These timings cannot isolate the effect of either change.

## Reproduce

Use Node 24.24.0, npm 11.21.3 and Bun 1.5.0 on PATH. The separate lockfile pins Jest 30.5.2, Vitest 5.1.2 and the Istanbul tools. Root dependencies are unnecessary. Run from the repository root with a fresh output path.

```sh
cd benchmarks/test-runners
npm ci --ignore-scripts
npm audit
npm test
node benchmark.mjs /tmp/night-results.json
```

Append `--smoke` for one measured round. The script refuses to overwrite an existing report. Use the same revision of the five source files for comparisons. The recorded runs used the suite from `881ce089` on an Apple M4 Pro (12 cores, 24 GiB), macOS 27.0.1 and Debian 12 arm64 under OrbStack (12 CPUs visible). The offline Linux run used the same sources and lockfile, with the Bun executable copied into the Node container.

- Node image `node@sha256:94e2ee3f505eff24c7ce2b866a6df9285f9652c42c9beefd1070ec3effc13e1f`
- Bun image `oven/bun@sha256:01967713f1169462f5d7a800801b3371a1061262bb44b9425a9049cee5d8eed8`

## What counts

- The harness strips TypeScript once from [the report suite](../../test/report/night.test.ts), its two case files and the two night modules targeted by [Stryker](../../scripts/stryker-report.config.mjs). It rewrites local imports and adapts test registration in a temporary directory. All runners execute the same synchronous bodies and `node:assert/strict` assertions. Each baseline must pass all 71 unique names in source order. A changed corpus requires a deliberate review.
- Each round runs the four commands sequentially and rotates the starting runner. Filesystem caches stay warm. The children use UTC and CI mode. Node uses one process without test isolation, Jest runs in band with the Node environment and no transforms, Vitest uses one thread worker and Bun runs its built-in test command. No React Native rendering, Expo preset, watch mode or installation is timed.
- Startup spans spawn to first callback entry. Callbacks span first entry to last return, including runner scheduling. Both use epoch-relative performance timestamps across processes. Total uses the parent's monotonic clock through process exit, including reporting and cleanup by the runner. RSS samples the test process in its final hook before writing the probe. It excludes other processes and can miss the peak.
- Separate Istanbul runs covered **104/104 lines, 121/121 statements, 19/19 functions and 97/98 branches** on every runner and platform. These are counts on the stripped modules. Native coverage providers and repository coverage thresholds are outside this comparison.
- All four runners detected **4/4** separate edits on both systems. The edits affect touching intervals, awake time, the minute boundary and the chart tick boundary. A kill requires an assertion failure, the full sequence and exit code 1. A passing mutant survives. A timeout, crash or invalid probe aborts the run. This small sample leaves the full Stryker gate in place.
