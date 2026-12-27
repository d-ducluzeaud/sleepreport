import type { Year } from "./history-data";
import { summarizeNight } from "./model/night";
import { assertDisjointWindows, observationDate } from "./model/trends";
import { duration } from "./ui/night";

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

// Only the seven synthetic wake dates shown in the consultation have matching vitals.
export async function readConsultationSleep(year: Year) {
  const sources = year();
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = `2026-12-${String(i + 7).padStart(2, "0")}`;
    const source = sources.get(date);
    if (!source) throw new Error("Missing consultation night");
    const { window } = source;
    observationDate({ date, window });
    return { date, source, window };
  });
  assertDisjointWindows(week);
  return Promise.all(
    week.map(async ({ date, source, window }) => {
      const night = summarizeNight(window, await source.read(window));
      if (night.status !== "complete" || !night.sleep)
        throw new Error("Incomplete consultation night");
      return {
        date,
        sleep: duration(night.asleepMs).text,
        awake: duration(night.stageMs.awake).text,
        onset: stamp(night.sleep.startMs),
        wake: stamp(night.sleep.endMs),
      };
    }),
  );
}
