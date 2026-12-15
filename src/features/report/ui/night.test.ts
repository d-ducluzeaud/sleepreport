import { expect, test } from "@jest/globals";
import { tickCases } from "../../../../test/report/presentation-cases";
import { summarizeNight } from "../model/night";
import { presentNight } from "./night";

const startMs = Date.parse("2026-12-13T00:00:00Z");
const minute = 60_000;
const window = { startMs, endMs: startMs + minute, timeZone: "Europe/Paris" } as const;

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
    report: { status: "incomplete", missing: "< 1 min", unknown: null },
  });
  const unknown = summarizeNight(window, [{ ...window, stage: "unspecified" }]);
  expect(presentNight(window, unknown)).toMatchObject({
    status: "ready",
    report: { status: "incomplete", missing: null, unknown: "1 min" },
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
