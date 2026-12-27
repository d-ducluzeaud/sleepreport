import { expect, test } from "@jest/globals";
import { minuitYear } from "@/composition/minuit-year";
import { summarizeNight } from "@/features/report/model/night";

const minute = 60_000;

test("the report distinguishes missing observations from wakefulness in the Minuit calendar", async () => {
  const year = minuitYear();
  async function report(date: string) {
    const source = year.get(date)!;
    return summarizeNight(source.window, await source.read(source.window));
  }
  expect(await report("2026-12-04")).toEqual({ status: "empty" });
  expect(await report("2026-12-18")).toMatchObject({
    status: "incomplete",
    missingMs: 23 * minute,
  });
  expect(await report("2026-12-13")).toMatchObject({
    status: "complete",
    asleepMs: 448 * minute,
    stageMs: { awake: 24 * minute },
  });
});

test.each([
  ["2026-07-01", 172, 77_299],
  ["2026-12-01", 29, 13_047],
] as const)(
  "complete nights from %s to year end preserve the synthetic totals",
  async (start, count, minutes) => {
    const durations = [];
    for (const [date, source] of minuitYear()) {
      if (date < start) continue;
      const night = summarizeNight(source.window, await source.read(source.window));
      if (night.status === "complete") durations.push(night.asleepMs);
    }
    expect(durations).toHaveLength(count);
    expect(durations.reduce((sum, duration) => sum + duration, 0)).toBe(minutes * minute);
  },
);
