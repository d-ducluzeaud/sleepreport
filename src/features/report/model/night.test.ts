import { expect, test } from "@jest/globals";
import minuit from "../../../../fixtures/medical/synthetic-minuit.json";
import { cases } from "../../../../test/report/night-cases";
import { summarizeNight } from "./night";

const minute = 60_000;
const paris = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  hour: "2-digit",
  minute: "2-digit",
});

test("Minuit spans midnight in Paris and accounts for all 472 minutes", () => {
  const window = {
    startMs: Date.parse("2026-12-12T22:12:00Z"),
    endMs: Date.parse("2026-12-13T06:04:00Z"),
  };
  const samples = minuit.samples.map(({ start, end, stage }) => ({
    startMs: Date.parse(start),
    endMs: Date.parse(end),
    stage,
  }));
  expect(samples).toHaveLength(23);
  const deep = samples.find(({ stage }) => stage === "deep");
  expect(deep).toBeDefined();
  expect(paris.format(deep!.startMs)).toBe("23:36");
  expect(paris.format(deep!.endMs)).toBe("00:17");

  const report = summarizeNight(window, samples);
  expect(report).toStrictEqual({
    status: "complete",
    periods: samples,
    observedMs: 472 * minute,
    asleepMs: 448 * minute,
    stageMs: { core: 247 * minute, deep: 106 * minute, rem: 95 * minute, awake: 24 * minute },
    sleep: window,
  });
  expect(paris.format(window.startMs)).toBe("23:12");
  expect(paris.format(window.endMs)).toBe("07:04");
});

test.each(cases)("$name", ({ window, samples, expected }) => {
  expect(summarizeNight(window, samples)).toStrictEqual(expected);
});

test.each([
  ["2026-03-29T00:30:00Z", "2026-03-29T01:30:00Z", 60],
  ["2026-10-24T23:30:00Z", "2026-10-25T02:30:00Z", 180],
] as const)("Paris 01:30–03:30 starting at %s uses elapsed time", (start, end, minutes) => {
  const window = { startMs: Date.parse(start), endMs: Date.parse(end) };
  expect(paris.format(window.startMs)).toBe("01:30");
  expect(paris.format(window.endMs)).toBe("03:30");
  expect(summarizeNight(window, [{ ...window, stage: "deep" }])).toStrictEqual({
    status: "complete",
    periods: [{ ...window, stage: "deep" }],
    observedMs: minutes * minute,
    asleepMs: minutes * minute,
    stageMs: { core: 0, rem: 0, deep: minutes * minute, awake: 0 },
    sleep: window,
  });
});
