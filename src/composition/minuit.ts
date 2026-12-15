import type { NightSource } from "@/features/report";

// Durations in minutes from the hand-authored Minuit scenario. The requested
// window is independent of sample coverage, including on an incomplete night.
const samples = [
  ["core", 24],
  ["deep", 41],
  ["core", 33],
  ["rem", 11],
  ["awake", 5],
  ["core", 27],
  ["deep", 34],
  ["core", 21],
  ["rem", 18],
  ["awake", 7],
  ["core", 30],
  ["deep", 21],
  ["core", 27],
  ["rem", 25],
  ["awake", 3],
  ["core", 22],
  ["deep", 10],
  ["core", 18],
  ["rem", 19],
  ["awake", 9],
  ["core", 25],
  ["rem", 22],
  ["core", 20],
] as const;

export const minuit: NightSource = {
  window: {
    startMs: Date.parse("2026-12-12T22:12:00Z"),
    endMs: Date.parse("2026-12-13T06:04:00Z"),
    timeZone: "Europe/Paris",
  },
  async read() {
    let next = Date.parse("2026-12-12T22:12:00Z");
    return samples.map(([stage, minutes]) => {
      const startMs = next;
      next += minutes * 60_000;
      return { startMs, endMs: next, stage };
    });
  },
};
