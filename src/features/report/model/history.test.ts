import { expect, test } from "@jest/globals";
import { historyPeriod, monthInsights } from "./history";
import { summarizeNight } from "./night";
import { summarizeTrends } from "./trends";

function recorded(date: string, seconds: number, ...stages: string[]) {
  const endMs = Date.parse(date + "T06:00:00Z");
  const window = { startMs: endMs - seconds * 1000, endMs, timeZone: "Europe/Paris" } as const;
  return {
    window,
    night: summarizeNight(
      window,
      stages.map((stage) => ({ ...window, stage })),
    ),
  };
}

test("preserves the unrounded mean and includes zero in complete-night limits", () => {
  const trend = summarizeTrends({ kind: "week", anchor: "2026-03-31" }, [
    recorded("2026-03-25", 120, "awake"),
    recorded("2026-03-26", 90, "core"),
    recorded("2026-03-27", 169, "rem"),
    recorded("2026-03-28", 480),
    recorded("2026-03-29", 480, "other"),
    recorded("2026-03-30", 480, "core", "deep"),
  ]);
  expect(historyPeriod(trend)).toStrictEqual({
    count: 3,
    min: 0,
    mean: 259 / 180,
    max: 169 / 60,
    days: [
      { date: "2026-03-25", status: "complete", minutes: 0 },
      { date: "2026-03-26", status: "complete", minutes: 1.5 },
      { date: "2026-03-27", status: "complete", minutes: 169 / 60 },
      { date: "2026-03-28", status: "empty" },
      { date: "2026-03-29", status: "incomplete" },
      { date: "2026-03-30", status: "conflict" },
      { date: "2026-03-31", status: "absent" },
    ],
  });
});

test("no complete night has no extrema or mean", () => {
  const day = "2026-12-04";
  const trend = summarizeTrends({ kind: "custom", start: day, end: day }, [recorded(day, 60)]);
  expect(historyPeriod(trend)).toStrictEqual({ count: 0, days: [{ date: day, status: "empty" }] });
});

test("uses the Paris end date even when a Saturday starts on Friday in UTC", () => {
  const endMs = Date.parse("2026-07-03T22:00:00Z");
  const window = { startMs: endMs - 90_000, endMs, timeZone: "Europe/Paris" } as const;
  const entries = [
    { window, night: summarizeNight(window, [{ ...window, stage: "core" }]) },
    recorded("2026-07-01", 31, "deep"),
    recorded("2026-07-02", 60, "awake"),
    recorded("2026-07-03", 480),
    recorded("2026-07-05", 60, "other"),
    recorded("2026-07-06", 120, "rem", "deep"),
    recorded("2026-06-30", 30, "rem"),
  ];
  function period(anchor: string, months: 1 | 6) {
    return historyPeriod(summarizeTrends({ kind: "months", anchor, months }, entries));
  }
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = "2026-" + String(i + 1).padStart(2, "0");
    return { month, ...period(month + "-01", 1) };
  });
  const semesters = [period("2026-06-30", 6), period("2026-12-31", 6)] as const;
  const insights = monthInsights({ months, semesters }, 6);
  expect(insights?.previous?.delta).toBe(31 / 180);
  expect(insights?.weekend).toEqual({
    weekendCount: 1,
    weekendMean: 1.5,
    weekdayCount: 2,
    weekdayMean: 31 / 120,
    delta: 149 / 120,
  });
  expect(insights?.context).toEqual(insights?.weekend);
  expect(insights?.extremes).toEqual({
    delta: 1.5,
    shortest: { date: "2026-07-02", minutes: 0 },
    longest: { date: "2026-07-04", minutes: 1.5 },
  });
});
