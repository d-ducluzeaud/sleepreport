import minuit from "../../fixtures/medical/synthetic-minuit.json" with { type: "json" };
import { validateFixture } from "../../scripts/validate-fixtures.ts";
import { minuitScenario } from "../../src/composition/minuit-scenario.ts";
import type { Observation } from "../../src/features/report/model/night.ts";
import type { NightWindow } from "../../src/features/report/ui/night.ts";

type SyntheticNight = { readonly window: NightWindow; readonly samples: readonly Observation[] };

function nightFor(date: Date, index: number): SyntheticNight {
  const calendar = date.toISOString().slice(0, 10);
  if (calendar === "2026-12-13") {
    validateFixture(minuit);
    const samples = minuit.samples.map(({ stage, start, end }) => ({
      stage,
      startMs: Date.parse(start),
      endMs: Date.parse(end),
    }));
    return {
      window: {
        startMs: samples[0]!.startMs,
        endMs: samples.at(-1)!.endMs,
        timeZone: "Europe/Paris",
      },
      samples,
    };
  }
  return minuitScenario(date, index);
}

export function syntheticYear(): readonly SyntheticNight[] {
  return Array.from({ length: 365 }, (_, index) =>
    nightFor(new Date(Date.UTC(2026, 0, index + 1)), index),
  );
}
