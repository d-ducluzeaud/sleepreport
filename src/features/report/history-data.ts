import { historyPeriod } from "./model/history";
import { summarizeNight, type Observation } from "./model/night";
import { assertDisjointWindows, createTrendSummarizer, observationDate } from "./model/trends";
import type { NightWindow } from "./ui/night";

export type NightSource = {
  readonly window: NightWindow;
  readonly read: (window: NightWindow) => Promise<readonly Observation[]>;
};

export type Year = () => ReadonlyMap<string, NightSource>;

export async function readHistory(year: Year) {
  const sources = Array.from(year(), ([date, source]) => {
    const { window } = source;
    observationDate({ date, window });
    return { date, window, source };
  });
  assertDisjointWindows(sources);
  const entries = await Promise.all(
    sources.map(async ({ date, window, source }) => {
      const night = summarizeNight(window, await source.read(window));
      return { date, window, night };
    }),
  );
  const summarize = createTrendSummarizer(entries);
  function period(anchor: string, months: 1 | 6) {
    return historyPeriod(summarize({ kind: "months", anchor, months }));
  }
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = "2026-" + String(index + 1).padStart(2, "0");
    return { month, ...period(month + "-01", 1) };
  });
  return {
    entries: new Map(entries.map((entry) => [entry.date, entry])),
    months,
    semesters: [period("2026-06-30", 6), period("2026-12-31", 6)] as const,
  };
}

export type HistoryData = Awaited<ReturnType<typeof readHistory>>;
