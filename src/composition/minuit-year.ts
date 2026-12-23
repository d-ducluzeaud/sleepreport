import type { NightSource } from "@/features/report";
import { minuit } from "./minuit";
import { minuitScenario } from "./minuit-scenario";

export function minuitYear(): ReadonlyMap<string, NightSource> {
  const sources = new Map<string, NightSource>();
  for (let index = 0; index < 365; index++) {
    const morning = new Date(Date.UTC(2026, 0, index + 1));
    const date = morning.toISOString().slice(0, 10);
    if (date === "2026-12-13") {
      sources.set(date, minuit);
      continue;
    }
    const { window, samples } = minuitScenario(morning, index);
    sources.set(date, {
      window,
      async read() {
        return samples.map((sample) => ({ ...sample }));
      },
    });
  }
  return sources;
}
