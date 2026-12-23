import assert from "node:assert/strict";
import { test } from "node:test";
import { historyPeriod, monthInsights } from "../../src/features/report/model/history.ts";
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

function history(...entries: ReturnType<typeof entry>[]) {
  function period(anchor: string, months: 1 | 6) {
    return historyPeriod(summarizeTrends({ kind: "months", anchor, months }, entries));
  }
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = "2026-" + String(i + 1).padStart(2, "0");
    return { month, ...period(month + "-01", 1) };
  });
  return { months, semesters: [period("2026-06-30", 6), period("2026-12-31", 6)] as const };
}

test("July compares to June while the weekend context changes halves", () => {
  const year = history(
    entry("2026-01-03", "deep", 60),
    entry("2026-06-01", "core", 180),
    entry("2026-06-06", "core", 60),
    entry("2026-07-03", "core", 90),
    entry("2026-07-04", "awake", 120),
    entry("2026-07-05", "core", 240),
    entry("2026-07-06", "core", 30),
    entry("2026-07-11", "unknown", 180),
    entry("2026-12-01", "core", 240),
  );
  const july = monthInsights(year, 6);
  assert.deepEqual(july?.previous, { month: "2026-06", count: 2, days: 30, mean: 2, delta: -0.5 });
  assert.deepEqual(july?.weekend, {
    weekdayCount: 2,
    weekdayMean: 1,
    weekendCount: 2,
    weekendMean: 2,
    delta: 1,
  });
  assert.deepEqual(july?.context, {
    weekdayCount: 3,
    weekdayMean: 2,
    weekendCount: 2,
    weekendMean: 2,
    delta: 0,
  });
  const june = monthInsights(year, 5);
  assert.deepEqual(june?.context, {
    weekdayCount: 1,
    weekdayMean: 3,
    weekendCount: 2,
    weekendMean: 1,
    delta: -2,
  });
  assert.equal(june?.previous, null);
  assert.equal(monthInsights(year, 0)?.previous, null);
  assert.equal(monthInsights(year, 0)?.weekend, null);
  assert.equal(monthInsights(year, 11)?.weekend, null);
  assert.equal(monthInsights(year, 11)?.context, null);
  assert.equal(monthInsights(year, 3), null);
});

test("resolves ties to the first complete date, including zero and fractional minutes", () => {
  const year = history(
    entry("2026-03-01", "awake", 60),
    entry("2026-03-02", "awake", 60),
    entry("2026-03-03", "core", 121),
    entry("2026-03-04", "core", 121),
    entry("2026-04-04", "deep", 61),
    entry("2026-04-05", "deep", 61),
    entry("2026-05-01", "deep", 121),
  );
  assert.deepEqual(monthInsights(year, 2)?.extremes, {
    delta: 121 / 60,
    shortest: { date: "2026-03-01", minutes: 0 },
    longest: { date: "2026-03-03", minutes: 121 / 60 },
  });
  assert.equal(monthInsights(year, 3)?.extremes, null);
  assert.equal(monthInsights(year, 4)?.extremes, null);
  assert.equal(monthInsights(year, 4)?.previous?.delta, 1);
});

test("keeps millisecond differences with unequal denominators across groups", () => {
  const year = history(
    entry("2026-02-01", "deep", 60.001),
    entry("2026-02-02", "deep", 60),
    entry("2026-03-01", "deep", 60.001),
    entry("2026-03-02", "deep", 60),
    entry("2026-03-03", "deep", 60),
  );
  const march = monthInsights(year, 2);
  assert.equal(march?.previous?.delta, -1 / (6 * minute));
  assert.equal(march?.weekend?.delta, 1 / minute);
  assert.equal(march?.extremes?.delta, 1 / minute);
  assert.equal(march?.weekend?.weekendMean, 60_001 / minute);
  assert.equal(march?.half, 0);
  assert.equal(march?.month.month, "2026-03");
  assert.equal(monthInsights(year, 12), null);
});
