import { expect, test } from "@jest/globals";
import { summarizeNight } from "./night";
import { createTrendSummarizer, summarizeTrends } from "./trends";

const hour = 3_600_000;

function recorded(start: string, end: string, ...stages: string[]) {
  const window = Object.freeze({
    startMs: Date.parse(start),
    endMs: Date.parse(end),
    timeZone: "Europe/Paris",
  });
  const samples = stages.map((stage) => ({ ...window, stage }));
  return Object.freeze({ window, night: Object.freeze(summarizeNight(window, samples)) });
}

test("a Paris week distinguishes unobserved, uncertain and fully awake nights", () => {
  const nights = Object.freeze([
    recorded("2026-03-30T21:00Z", "2026-03-30T22:00Z", "awake"),
    recorded("2026-03-29T00:30Z", "2026-03-29T01:30Z", "core"),
    recorded("2026-03-27T23:00Z", "2026-03-28T07:00Z", "other"),
    recorded("2026-03-26T23:00Z", "2026-03-27T07:00Z", "core", "deep"),
    recorded("2026-03-25T23:00Z", "2026-03-26T07:00Z"),
    recorded("2026-03-23T23:00Z", "2026-03-24T07:00Z", "deep"),
  ]);
  const core = { core: hour, deep: 0, rem: 0, awake: 0 };
  const awake = { core: 0, deep: 0, rem: 0, awake: hour };
  expect(summarizeTrends({ kind: "week", anchor: "2026-03-31" }, nights)).toStrictEqual({
    days: [
      { date: "2026-03-25", status: "absent" },
      { date: "2026-03-26", status: "empty" },
      { date: "2026-03-27", status: "conflict" },
      { date: "2026-03-28", status: "incomplete" },
      { date: "2026-03-29", status: "complete", asleepMs: hour, stageMs: core },
      { date: "2026-03-30", status: "absent" },
      { date: "2026-03-31", status: "complete", asleepMs: 0, stageMs: awake },
    ],
    completeNights: 2,
    total: { asleepMs: hour, stageMs: { ...core, awake: hour } },
    mean: { asleepMs: hour / 2, stageMs: { ...core, core: hour / 2, awake: hour / 2 } },
  });
});

test("a custom day counts both occurrences of the repeated Paris hour", () => {
  const night = recorded("2026-10-24T23:30Z", "2026-10-25T02:30Z", "rem");
  const period = { kind: "custom", start: "2026-10-25", end: "2026-10-25" } as const;
  expect(summarizeTrends(period, [night]).mean?.stageMs.rem).toBe(3 * hour);
});

test.each([
  [1, "2024-02-14", "2024-02-01", "2024-02-29", 29],
  [3, "2024-03-31", "2024-01-01", "2024-03-31", 91],
  [6, "2025-01-31", "2024-08-01", "2025-01-31", 184],
  [12, "2024-02-29", "2023-03-01", "2024-02-29", 366],
] as const)(
  "%i calendar months including the entire anchor month",
  (months, anchor, start, end, length) => {
    const { days, completeNights, total, mean } = summarizeTrends(
      { kind: "months", months, anchor },
      [],
    );
    expect(days).toHaveLength(length);
    expect(days[0]?.date).toBe(start);
    expect(days.at(-1)?.date).toBe(end);
    expect(completeNights).toBe(0);
    expect(total).toBeNull();
    expect(mean).toBeNull();
  },
);

test.each([
  { kind: "week", anchor: "2025-02-29" },
  { kind: "months", months: 1, anchor: "2025-4-1" },
  { kind: "custom", start: "2025-02-02", end: "2025-02-01" },
  { kind: "custom", start: "2024-01-01", end: "2025-01-01" },
] as const)("rejects an invalid or unbounded period %p", (period) => {
  expect(() => summarizeTrends(period, [])).toThrow(RangeError);
});

test("a single query checks its period first, while a reusable index validates all nights up front", () => {
  const night = recorded("2026-04-01T21:00Z", "2026-04-02T06:00Z", "core");
  const invalid = { kind: "week", anchor: "2026-04-31" } as const;
  expect(() => summarizeTrends(invalid, [night, night])).toThrow("Invalid calendar day");
  expect(() => createTrendSummarizer([night, night])).toThrow("overlapping observation window");
  const summarize = createTrendSummarizer([night]);
  expect(() => summarize(invalid)).toThrow("Invalid calendar day");
  expect(summarize({ kind: "week", anchor: "2026-04-02" }).completeNights).toBe(1);
});

test("rejects duplicated days, overlapping windows and invalid windows", () => {
  const period = { kind: "week", anchor: "2026-04-04" } as const;
  const first = recorded("2026-04-01T21:00Z", "2026-04-01T23:00Z", "core");
  const duplicate = recorded("2026-04-02T00:00Z", "2026-04-02T05:00Z");
  const overlap = recorded("2026-04-01T22:00Z", "2026-04-02T23:00Z");
  const reversed = recorded("2026-04-02T00:00Z", "2026-04-01T00:00Z");
  for (const other of [duplicate, overlap, reversed]) {
    expect(() => summarizeTrends(period, [first, other])).toThrow(RangeError);
  }
});

test("a gap excludes the night, and a summary cannot be reassigned to another window", () => {
  const period = { kind: "week", anchor: "2026-04-04" } as const;
  const { window } = recorded("2026-04-01T21:00Z", "2026-04-02T06:00Z");
  const night = summarizeNight(window, [{ ...window, stage: "deep", startMs: window.startMs + 1 }]);
  const result = summarizeTrends(period, [{ window, night }]);
  expect(result.days.at(-3)).toStrictEqual({ date: "2026-04-02", status: "incomplete" });
  expect(result.mean).toBeNull();
  expect(() =>
    summarizeTrends(period, [{ window: { ...window, endMs: window.endMs + 1 }, night }]),
  ).toThrow(/does not match/);
});

test.each([
  ["2026-03-29T22:00Z", "2026-03-30"],
  ["2026-10-25T23:00Z", "2026-10-26"],
] as const)("checks the key at Paris midnight after the clock change at %s", (end, date) => {
  const night = recorded(end.slice(0, 10) + "T21:00Z", end, "core");
  const period = { kind: "week", anchor: date } as const;
  expect(summarizeTrends(period, [{ ...night, date }])).toEqual(summarizeTrends(period, [night]));
  expect(() => summarizeTrends(period, [{ ...night, date: end.slice(0, 10) }])).toThrow(
    "Observation key does not match the Paris date",
  );
});

test("unordered windows on different Paris dates can touch but cannot share a millisecond", () => {
  const period = { kind: "week", anchor: "2026-04-04" } as const;
  const first = recorded("2026-04-01T20:00Z", "2026-04-01T21:00Z", "core");
  const touching = recorded("2026-04-01T21:00Z", "2026-04-01T22:00Z", "rem");
  const overlap = recorded("2026-04-01T20:59:59.999Z", "2026-04-01T22:00Z", "rem");
  expect(summarizeTrends(period, Object.freeze([touching, first])).completeNights).toBe(2);
  expect(() => summarizeTrends(period, [overlap, first])).toThrow(
    "Invalid or overlapping observation window",
  );
});
