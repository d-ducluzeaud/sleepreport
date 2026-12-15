export type Interval = { readonly startMs: number; readonly endMs: number };
export type Observation = Interval & { readonly stage: string };
type Stage = "core" | "deep" | "rem" | "awake";
type StageDurations = Record<Stage, number>;

type Period = Interval & { readonly stage: Stage | "missing" | "unknown" };

export type Night =
  | { status: "empty" }
  | { status: "inconsistent" }
  | {
      status: "incomplete";
      periods: readonly Period[];
      stageMs: StageDurations;
      missingMs: number;
      unknownMs: number;
    }
  | {
      status: "complete";
      periods: readonly Period[];
      observedMs: number;
      asleepMs: number;
      stageMs: StageDurations;
      sleep: Interval | null;
    };

const dateLimit = 8_640_000_000_000_000;

function valid({ startMs, endMs }: Interval): boolean {
  return (
    Number.isInteger(startMs) &&
    Number.isInteger(endMs) &&
    startMs >= -dateLimit &&
    endMs <= dateLimit &&
    startMs < endMs &&
    Number.isSafeInteger(endMs - startMs)
  );
}

function isKnown(stage: string): stage is Stage {
  return stage === "awake" || stage === "core" || stage === "deep" || stage === "rem";
}

/** All instants are UTC epoch milliseconds, inclusive at the start and exclusive at the end. */
export function summarizeNight(window: Interval, samples: readonly Observation[]): Night {
  if (!valid(window) || !samples.every(valid)) return { status: "inconsistent" };
  const stageMs: StageDurations = { core: 0, deep: 0, rem: 0, awake: 0 };
  const observedMs = window.endMs - window.startMs;
  let missingMs = observedMs;
  let sleep: { startMs: number; endMs: number } | null = null;
  let unknownMs = 0;

  // In start order only the last counted stage can overlap the next sample.
  let coveredUntil = window.startMs;
  const periods: Period[] = [];
  let previousStage: string | undefined;
  for (const sample of [...samples].sort((a, b) => a.startMs - b.startMs)) {
    const { stage } = sample;
    const startMs = Math.max(sample.startMs, window.startMs);
    const endMs = Math.min(sample.endMs, window.endMs);
    if (startMs >= endMs) continue;

    if (startMs < coveredUntil && previousStage !== stage) return { status: "inconsistent" };
    if (endMs <= coveredUntil) continue;
    if (startMs > coveredUntil) {
      periods.push({ startMs: coveredUntil, endMs: startMs, stage: "missing" });
    }
    const last = periods.at(-1);
    const phase = isKnown(stage) ? stage : "unknown";
    if (last?.stage === phase) {
      periods[periods.length - 1] = { startMs: last.startMs, endMs, stage: phase };
    } else {
      periods.push({ startMs, endMs, stage: phase });
    }
    const duration = endMs - Math.max(startMs, coveredUntil);
    missingMs -= duration;
    coveredUntil = endMs;
    previousStage = stage;
    if (phase === "unknown") {
      unknownMs += duration;
      continue;
    }
    stageMs[phase] += duration;
    if (phase !== "awake") {
      if (sleep === null) sleep = { startMs, endMs };
      else sleep.endMs = endMs;
    }
  }

  if (previousStage === undefined) return { status: "empty" };
  if (coveredUntil < window.endMs)
    periods.push({ startMs: coveredUntil, endMs: window.endMs, stage: "missing" });
  if (unknownMs > 0 || missingMs > 0)
    return { status: "incomplete", periods, stageMs, missingMs, unknownMs };
  return {
    status: "complete",
    periods,
    observedMs,
    asleepMs: observedMs - stageMs.awake,
    stageMs,
    sleep,
  };
}
