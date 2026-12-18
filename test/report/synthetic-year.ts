import minuit from "../../fixtures/medical/synthetic-minuit.json" with { type: "json" };
import { validateFixture } from "../../scripts/validate-fixtures.ts";
import type { Observation } from "../../src/features/report/model/night.ts";
import type { NightWindow } from "../../src/features/report/ui/night.ts";

type SyntheticNight = { readonly window: NightWindow; readonly samples: readonly Observation[] };
const minute = 60_000;
const timeZone = "Europe/Paris";

// Hand-authored test scenarios, not a physiological model. The date identifies
// the morning. Paris changes offset after midnight on both transition dates.
function nightFor(date: Date, index: number): SyntheticNight {
  const day = date.getUTCDate();
  const calendar = date.toISOString().slice(0, 10);
  if (calendar === "2026-12-13") {
    validateFixture(minuit);
    const samples = minuit.samples.map(({ stage, start, end }) => ({
      stage,
      startMs: Date.parse(start),
      endMs: Date.parse(end),
    }));
    return {
      window: { startMs: samples[0]!.startMs, endMs: samples.at(-1)!.endMs, timeZone },
      samples,
    };
  }
  const summer = calendar > "2026-03-29" && calendar <= "2026-10-25";
  const midnight = Date.parse(calendar + "T00:00:00" + (summer ? "+02:00" : "+01:00"));
  const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6;
  const bedtime = [-43, -21, -58, -36, -12, -50, -65, -29, -38, -18, -55][index % 11]!;
  const startMs = midnight + (bedtime + (weekend ? 36 : 0)) * minute;
  const samples: Observation[] = [];
  let cursor = startMs;
  function add(stage: string, minutes: number) {
    const endMs = cursor + minutes * minute;
    if (minutes > 0) samples.push({ stage, startMs: cursor, endMs });
    cursor = endMs;
  }

  // Stagger the patterns so a weekday does not always repeat the same night.
  const length = [-7, 1, -2, 5, -4, 3, 7, -5, 0, 4, -3, 6, -1][index % 13]!;
  const depth = [3, -5, 7, -2, 0][index % 5]!;
  const wake = [2, 7, 0, 4, 13, 3, 5, 0, 9][index % 9]!;
  add("core", 30 + length);
  add("deep", 39 + depth);
  add("core", 25);
  add("rem", 11 + length);
  add("awake", wake);
  add("core", 30 - depth);
  add("deep", 29 + length);
  add("core", 22);
  add("rem", 17 + depth);
  add("awake", 3 + (index % 6));
  if (day === 18) cursor += 23 * minute;
  add("core", 31 + length);
  add("deep", 18 + depth);
  add("core", 21);
  add("rem", 23 - length);
  add("awake", 2 + (index % 8));
  add("core", 38 + length);
  add("rem", 25);
  add("awake", index % 4 === 0 ? 0 : 4 + (index % 5));
  add("core", 30 + length);
  add("rem", 27 + length + (weekend ? 10 : 0));
  add("core", 22 + (weekend ? 19 : 0));
  return { window: { startMs, endMs: cursor, timeZone }, samples: day === 4 ? [] : samples };
}

export function syntheticYear(): readonly SyntheticNight[] {
  return Array.from({ length: 365 }, (_, index) =>
    nightFor(new Date(Date.UTC(2026, 0, index + 1)), index),
  );
}
