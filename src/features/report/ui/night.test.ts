import { expect, test } from "@jest/globals";
import { sleepCases, tickCases } from "../../../../test/report/presentation-cases";
import { summarizeNight } from "../model/night";
import { presentNight } from "./night";

const startMs = Date.parse("2026-12-13T00:00:00Z");
const minute = 60_000;
const window = { startMs, endMs: startMs + minute, timeZone: "Europe/Paris" } as const;

test.each(sleepCases)("formats %i ms of recorded sleep", (asleepMs, text, spoken) => {
  const endMs = startMs + asleepMs;
  const span = { ...window, endMs: endMs + minute };
  const observations = [{ startMs: endMs, endMs: span.endMs, stage: "awake" }];
  if (asleepMs) observations.unshift({ startMs, endMs, stage: "deep" });
  expect(presentNight(span, summarizeNight(span, observations))).toMatchObject({
    status: "ready",
    report: { status: "complete", total: { text, spoken: `${spoken} de sommeil enregistré` } },
  });
});

test.each(tickCases)("places interior labels for $minutes minutes", ({ minutes, expected }) => {
  const span = { ...window, endMs: startMs + minutes * minute };
  expect(presentNight(span, summarizeNight(span, [{ ...span, stage: "core" }]))).toMatchObject({
    status: "ready",
    report: { ticks: expected },
  });
});

test("distinguishes a sub-minute gap from a fully observed unknown phase", () => {
  const summary = summarizeNight(window, [{ ...window, endMs: window.endMs - 1, stage: "deep" }]);
  expect(presentNight(window, summary)).toMatchObject({
    status: "ready",
    report: {
      status: "incomplete",
      missing: { text: "< 1 min", spoken: "moins d’une minute" },
      unknown: null,
    },
  });
  const unknown = summarizeNight(window, [{ ...window, stage: "unspecified" }]);
  expect(presentNight(window, unknown)).toMatchObject({
    status: "ready",
    report: { status: "incomplete", missing: null, unknown: { text: "1 min", spoken: "1 minute" } },
  });
});

test.each([
  ["2026-12-31T22:30:00Z", "Nuit du 31 décembre 2026 au 1 janvier 2027"],
  ["2026-09-30T21:30:00Z", "Nuit du 30 septembre au 1 octobre"],
])("shows a Paris calendar boundary from %s", (start, title) => {
  const startMs = Date.parse(start);
  const span = { ...window, startMs, endMs: startMs + 60 * minute };
  expect(presentNight(span, summarizeNight(span, [{ ...span, stage: "core" }]))).toMatchObject({
    status: "ready",
    report: { title, start: "23:30", end: "00:30" },
  });
});

test.each([
  ["2026-12-12T22:12:00Z", "2026-12-13T06:04:00Z", 48 / 472],
  ["2026-03-28T22:00:00Z", "2026-03-29T05:00:00Z", 1 / 7],
  ["2026-10-24T21:00:00Z", "2026-10-25T06:00:00Z", 1 / 9],
  ["2026-12-12T22:59:59.999Z", "2026-12-12T23:00:00.001Z", 0.5],
  ["2026-12-12T22:00:00Z", "2026-12-12T23:00:00Z", null],
  ["2026-12-12T23:00:00Z", "2026-12-13T03:00:00Z", null],
  ["2026-12-13T00:00:00Z", "2026-12-13T04:00:00Z", null],
] as const)(
  "positions only an interior Paris midnight from %s to %s",
  (start, end, midnightPosition) => {
    const span = { ...window, startMs: Date.parse(start), endMs: Date.parse(end) };
    expect(presentNight(span, summarizeNight(span, [{ ...span, stage: "deep" }]))).toMatchObject({
      status: "ready",
      report: { midnightPosition },
    });
  },
);
