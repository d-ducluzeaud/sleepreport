import assert from "node:assert/strict";
import { test } from "node:test";
import { historyPeriod } from "../../src/features/report/model/history.ts";
import { summarizeNight } from "../../src/features/report/model/night.ts";
import { summarizeTrends } from "../../src/features/report/model/trends.ts";

const minute = 60_000;
const period = { kind: "custom", start: "2026-12-01", end: "2026-12-04" } as const;

function entry(date: string, stage: string, seconds: number) {
  const endMs = Date.parse(date + "T06:00:00Z");
  const window = { startMs: endMs - seconds * 1000, endMs, timeZone: "Europe/Paris" } as const;
  return { window, night: summarizeNight(window, [{ ...window, stage }]) };
}

test("the calendar preserves unavailable dates without inventing a range", () => {
  const trend = summarizeTrends(period, [entry("2026-12-03", "unknown", 120)]);
  assert.deepEqual(historyPeriod(trend), {
    days: [
      { date: "2026-12-01", status: "absent" },
      { date: "2026-12-02", status: "absent" },
      { date: "2026-12-03", status: "incomplete" },
      { date: "2026-12-04", status: "absent" },
    ],
    count: 0,
  });
});

test("zero counts and the average keeps the precision of the original observations", () => {
  const trend = summarizeTrends(period, [
    entry("2026-12-01", "core", 89),
    entry("2026-12-02", "awake", 120),
    entry("2026-12-04", "deep", 181),
  ]);
  assert.equal(trend.mean?.asleepMs, 1.5 * minute);
  assert.deepEqual(historyPeriod(trend), {
    days: [
      { date: "2026-12-01", status: "complete", minutes: 89 / 60 },
      { date: "2026-12-02", status: "complete", minutes: 0 },
      { date: "2026-12-03", status: "absent" },
      { date: "2026-12-04", status: "complete", minutes: 181 / 60 },
    ],
    count: 3,
    min: 0,
    mean: 1.5,
    max: 181 / 60,
  });
});

test("one 90-second reading puts the mean on both limits", () => {
  const trend = summarizeTrends(period, [entry("2026-12-03", "core", 90)]);
  const { min, mean, max } = historyPeriod(trend);
  assert.deepEqual([min, mean, max], [1.5, 1.5, 1.5]);
});
