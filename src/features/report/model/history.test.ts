import { expect, test } from "@jest/globals";
import { historyPeriod } from "./history";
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
