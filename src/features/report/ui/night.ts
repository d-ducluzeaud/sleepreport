import type { Interval, Night as Summary } from "../model/night";

import type { phases, periodStyles } from "./phases";

export type NightWindow = Interval & { readonly timeZone: "Europe/Paris" };

type Recorded = Extract<Summary, { status: "incomplete" | "complete" }>;
type Period = {
  startMs: number;
  phase: keyof typeof periodStyles;
  range: string;
  duration: string;
  weight: number;
};

export type Night = {
  title: string;
  date: string;
  start: string;
  end: string;
  phases: Record<keyof typeof phases, string | null>;
  ticks: readonly { label: string; position: number }[];
  periods: readonly [Period, ...Period[]];
} & (
  | {
      status: "complete";
      total: ReturnType<typeof sleepTotal>;
      observed: string;
      sleep: { onset: string; wake: string } | null;
    }
  | { status: "incomplete"; missing: string | null; unknown: string | null }
);

const minute = 60_000;
const hour = 60 * minute;
function parts(ms: number) {
  if (ms > 0 && ms < minute) return null;
  return {
    hours: String(Math.floor(ms / hour)),
    minutes: String(Math.floor((ms % hour) / minute)).padStart(2, "0"),
  };
}

const underMinute = "< 1 min";

function sleepTotal(ms: number) {
  const time = parts(ms);
  if (!time)
    return { text: underMinute, spoken: "Moins d’une minute de sommeil enregistré", parts: null };
  return {
    text: `${time.hours} h ${time.minutes}`,
    spoken: `${time.hours} heures ${time.minutes} minutes de sommeil enregistré`,
    parts: time,
  };
}

function duration(ms: number) {
  const time = parts(ms);
  if (!time) return underMinute;
  const { hours, minutes } = time;
  return hours === "0" ? `${Number(minutes)} min` : `${hours} h ${minutes}`;
}

function dates({ startMs, endMs, timeZone }: NightWindow) {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("fr-FR", { ...options, timeZone });
  const day = format({ day: "numeric" });
  const month = format({ month: "long" });
  const year = format({ year: "numeric" });
  const full = format({ day: "numeric", month: "long", year: "numeric" });
  const short = format({ day: "numeric", month: "long" });
  const sameYear = year.format(startMs) === year.format(endMs);
  const sameDay = full.format(startMs) === full.format(endMs);
  const first = !sameYear
    ? full.format(startMs)
    : month.format(startMs) === month.format(endMs)
      ? day.format(startMs)
      : short.format(startMs);
  const last = sameYear ? short.format(endMs) : full.format(endMs);
  return {
    title: sameDay ? `Nuit du ${last}` : `Nuit du ${first} au ${last}`,
    date: `${sameDay ? "" : first + " – "}${full.format(endMs)} · Paris`,
  };
}

function prepare(window: NightWindow, night: Recorded): Night {
  const { startMs, endMs, timeZone } = window;
  const clock = new Intl.DateTimeFormat("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit" });
  const { core, deep, rem, awake } = night.stageMs;
  const periods = night.periods.map(({ stage, startMs, endMs }): Period => ({
    startMs,
    phase: stage === "core" ? "light" : stage,
    range: `${clock.format(startMs)} – ${clock.format(endMs)}`,
    duration: duration(endMs - startMs),
    // Yoga leaves space unused when flex weights sum to less than one.
    weight: endMs - startMs,
  }));
  const [first, ...rest] = periods;
  if (!first) throw new Error("Missing observation");
  const span = endMs - startMs;
  // Two whole-hour marks near the thirds. Reserve space for both end labels.
  const ticks = [1, 2]
    .map((n) => Math.ceil((startMs + (n * span) / 3) / hour) * hour)
    .map((instant) => ({ label: clock.format(instant), position: (instant - startMs) / span }))
    .filter(({ position }) => position <= 0.8 && span >= 3 * hour);

  const phaseDuration = (ms: number) =>
    night.status === "incomplete" && ms === 0 ? null : duration(ms);
  const common = {
    ...dates(window),
    start: clock.format(startMs),
    end: clock.format(endMs),
    phases: {
      light: phaseDuration(core),
      deep: phaseDuration(deep),
      rem: phaseDuration(rem),
      awake: phaseDuration(awake),
    },
    periods: [first, ...rest] as const,
    ticks,
  };

  if (night.status === "incomplete")
    return {
      ...common,
      status: night.status,
      missing: night.missingMs ? duration(night.missingMs) : null,
      unknown: night.unknownMs ? duration(night.unknownMs) : null,
    };
  return {
    ...common,
    status: night.status,
    total: sleepTotal(night.asleepMs),
    observed: duration(night.observedMs),
    sleep: night.sleep && {
      onset: clock.format(night.sleep.startMs),
      wake: clock.format(night.sleep.endMs),
    },
  };
}

export function presentNight(window: NightWindow, night: Summary) {
  if (night.status === "inconsistent") return { status: "conflict" } as const;
  if (night.status === "empty") return { status: "empty" } as const;
  return { status: "ready", report: prepare(window, night) } as const;
}
