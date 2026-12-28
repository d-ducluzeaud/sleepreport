import {
  consultationPeriod,
  type Period,
  type ConsultationSleep,
} from "../../domain/consultation/index.ts";
import type { Year } from "./history-data";
import { summarizeNight } from "./model/night.ts";
import {
  assertDisjointWindows,
  observationDate,
  createTrendSummarizer,
  type summarizeTrends,
} from "./model/trends.ts";
import { duration } from "./ui/night.ts";

const day = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "numeric",
  month: "short",
});
const clock = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  hour: "2-digit",
  minute: "2-digit",
});
function stamp(ms: number) {
  return `${day.format(ms)} ${clock.format(ms)}`;
}

const month = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month: "long" });

// Nightly rows truncate to whole minutes, while the mean rounds once after aggregation.
function nightMinutes(ms: number): number | "<1" {
  return ms > 0 && ms < 60_000 ? "<1" : Math.floor(ms / 60_000);
}

function averages({ completeNights, days, mean }: ReturnType<typeof summarizeTrends>) {
  const sleepMinutes = mean ? Math.round(mean.asleepMs / 60_000) : null;
  const awakeMinutes = mean ? Math.round(mean.stageMs.awake / 60_000) : null;
  return {
    complete: completeNights,
    total: days.length,
    sleepMinutes,
    awakeMinutes,
    sleep: sleepMinutes === null ? "Non disponible" : duration(sleepMinutes * 60_000).text,
    awake: awakeMinutes === null ? "Non disponible" : duration(awakeMinutes * 60_000).text,
  };
}

export async function readConsultationSleep(
  year: Year,
  period: Period = "7 jours",
): Promise<ConsultationSleep | null> {
  const { start, end } = consultationPeriod(period);
  const weekly = period === "7 jours";
  const sources = Array.from(year(), ([date, source]) => {
    const { window } = source;
    observationDate({ date, window });
    return { date, window, source };
  });
  assertDisjointWindows(sources);
  const selected = sources.filter(({ date }) => date >= start && date <= end);
  if (weekly && selected.length !== 7) throw new Error("Missing consultation night");

  const entries = await Promise.all(
    selected.map(async ({ date, window, source }) => ({
      date,
      window,
      night: summarizeNight(window, await source.read(window)),
    })),
  );
  const summarize = createTrendSummarizer(entries);
  const trend = summarize({ kind: "custom", start, end });
  const nights = weekly
    ? entries
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(({ date, night }) => {
          if (night.status !== "complete" || !night.sleep)
            throw new Error("Incomplete consultation night");
          return {
            date,
            sleep: duration(night.asleepMs).text,
            awake: duration(night.stageMs.awake).text,
            sleepMinutes: nightMinutes(night.asleepMs),
            awakeMinutes: nightMinutes(night.stageMs.awake),
            onset: stamp(night.sleep.startMs),
            wake: stamp(night.sleep.endMs),
          };
        })
    : [];
  if (!trend.mean) return null;

  // Clip both partial months of the 30-day report to the selected wake dates.
  const months = [];
  if (!weekly) {
    let first: string = start;
    for (const [index, { date: last }] of trend.days.entries()) {
      if (trend.days[index + 1]?.date.slice(0, 7) === last.slice(0, 7)) continue;
      const label =
        Number(first.slice(-2)) +
        "–" +
        Number(last.slice(-2)) +
        " " +
        month.format(Date.parse(first));
      months.push({
        label,
        start: first,
        end: last,
        ...averages(summarize({ kind: "custom", start: first, end: last })),
      });
      first = trend.days[index + 1]?.date ?? end;
    }
  }
  return { period, ...averages(trend), nights, months };
}
