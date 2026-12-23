import type { Interval, Night } from "./night";

type Period =
  | { kind: "week"; anchor: string }
  | { kind: "months"; months: 1 | 3 | 6 | 12; anchor: string }
  | { kind: "custom"; start: string; end: string };

type Entry = {
  readonly date?: string;
  readonly window: Interval & { readonly timeZone: "Europe/Paris" };
  readonly night: Night;
};
type Durations = Pick<Extract<Night, { status: "complete" }>, "asleepMs" | "stageMs">;
type Day =
  | { date: string; status: "absent" | "empty" | "incomplete" | "conflict" }
  | ({ date: string; status: "complete" } & Durations);

const dayMs = 86_400_000;
const firstDay = Date.UTC(1000, 0, 1);
const lastDay = Date.UTC(9999, 11, 31);

// UTC midnight is an index for a civil date. Elapsed sleep always comes from the night.
function civilDate(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

function parseDay(date: string) {
  const ms = Date.parse(date);
  if (!Number.isFinite(ms) || civilDate(ms) !== date || ms < firstDay || ms > lastDay)
    throw new RangeError("Invalid calendar day");
  return ms;
}

function dateRange(period: Period) {
  if (period.kind === "custom") {
    const start = parseDay(period.start);
    const end = parseDay(period.end);
    if (start > end || end - start >= 366 * dayMs) throw new RangeError("Invalid date range");
    return { start, end };
  }

  const anchor = parseDay(period.anchor);
  let start = anchor - 6 * dayMs;
  let end = anchor;
  if (period.kind === "months") {
    if (![1, 3, 6, 12].includes(period.months)) throw new RangeError("Invalid month count");
    const date = new Date(anchor);
    const year = date.getUTCFullYear();
    const nextMonth = date.getUTCMonth() + 1;
    start = Date.UTC(year, nextMonth - period.months, 1);
    end = Date.UTC(year, nextMonth, 0);
  } else if (period.kind !== "week") throw new RangeError("Invalid period");
  if (start < firstDay) throw new RangeError("Period starts before supported dates");
  return { start, end };
}

const paris = new Intl.DateTimeFormat("en", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function observationDate(entry: Pick<Entry, "date" | "window">) {
  const { startMs, endMs, timeZone } = entry.window;
  if (
    timeZone !== "Europe/Paris" ||
    !Number.isInteger(startMs) ||
    !Number.isInteger(endMs) ||
    startMs < firstDay ||
    startMs >= endMs ||
    endMs >= lastDay + dayMs
  )
    throw new RangeError("Invalid or overlapping observation window");

  const parts = paris.formatToParts(endMs);
  const part = (name: string) => parts.find(({ type }) => type === name)?.value;
  const date = `${part("year")}-${part("month")}-${part("day")}`;
  if ("date" in entry && entry.date !== date)
    throw new RangeError("Observation key does not match the Paris date");
  if (date.length !== 10) throw new RangeError("Invalid or duplicate observation day");
  return date;
}

export function assertDisjointWindows(entries: readonly Pick<Entry, "window">[]) {
  let previousEnd = -Infinity;
  const sorted = [...entries].sort((a, b) => a.window.startMs - b.window.startMs);
  for (const { window } of sorted) {
    if (window.startMs < previousEnd)
      throw new RangeError("Invalid or overlapping observation window");
    previousEnd = window.endMs;
  }
}

function indexNights(entries: readonly Entry[]) {
  assertDisjointWindows(entries);
  const nights = new Map<string, Night>();
  for (const entry of entries) {
    const {
      window: { startMs, endMs },
      night,
    } = entry;
    const date = observationDate(entry);
    if (
      (night.status === "complete" || night.status === "incomplete") &&
      (night.periods[0]?.startMs !== startMs || night.periods.at(-1)?.endMs !== endMs)
    )
      throw new RangeError("Observation window does not match the night");

    if (nights.has(date)) throw new RangeError("Invalid or duplicate observation day");
    nights.set(date, night);
  }
  return nights;
}

/**
 * Pair each window with the unmodified result of summarizeNight(window, samples).
 * One point per Paris civil date. All durations are elapsed milliseconds.
 */
export function summarizeTrends(period: Period, entries: readonly Entry[]) {
  return summarizeRange(dateRange(period), indexNights(entries));
}

/** Validate one load once and reuse its private index across periods. */
export function createTrendSummarizer(entries: readonly Entry[]) {
  const nights = indexNights(entries);
  return (period: Period) => summarizeRange(dateRange(period), nights);
}

function summarizeRange(
  { start, end }: ReturnType<typeof dateRange>,
  nights: ReadonlyMap<string, Night>,
) {
  const stageMs = { core: 0, deep: 0, rem: 0, awake: 0 };
  let asleepMs = 0;
  let completeNights = 0;
  const days = Array.from({ length: (end - start) / dayMs + 1 }, (_, index): Day => {
    const date = civilDate(start + index * dayMs);
    const night = nights.get(date);
    if (!night) return { date, status: "absent" };
    if (night.status !== "complete")
      return { date, status: night.status === "inconsistent" ? "conflict" : night.status };

    completeNights++;
    asleepMs += night.asleepMs;
    for (const stage of ["core", "deep", "rem", "awake"] as const)
      stageMs[stage] += night.stageMs[stage];
    return { date, status: "complete", asleepMs: night.asleepMs, stageMs: { ...night.stageMs } };
  });
  const total = completeNights ? { asleepMs, stageMs } : null;
  const mean = completeNights
    ? {
        asleepMs: asleepMs / completeNights,
        stageMs: {
          core: stageMs.core / completeNights,
          deep: stageMs.deep / completeNights,
          rem: stageMs.rem / completeNights,
          awake: stageMs.awake / completeNights,
        },
      }
    : null;
  return { days, completeNights, total, mean };
}
