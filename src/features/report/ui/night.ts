import type { Interval, Night as Summary } from "../model/night";

import type { phases, periodStyles } from "./phases";

export type NightWindow = Interval & { readonly timeZone: "Europe/Paris" };

type Recorded = Extract<Summary, { status: "incomplete" | "complete" }>;
type Duration = { text: string; spoken: string };
type Period = {
  startMs: number;
  phase: keyof typeof periodStyles;
  range: string;
  clockChange?: string;
  duration: Duration;
  weight: number;
};

export type Night = {
  title: string;
  date: string;
  start: string;
  end: string;
  midnightPosition?: number | null;
  ticks: readonly { label: string; position: number }[];
  periods: readonly [Period, ...Period[]];
} & (
  | {
      status: "complete";
      total: ReturnType<typeof sleepTotal>;
      observed: Duration;
      phases: Record<keyof typeof phases, Duration>;
      sleep: { onset: string; wake: string } | null;
    }
  | {
      status: "incomplete";
      phases: Record<keyof typeof phases, Duration | null>;
      missing: Duration | null;
      unknown: Duration | null;
    }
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

function spokenDuration({ hours, minutes }: { hours: string; minutes: string }) {
  const count = Number(minutes);
  const minuteLabel = `${count} ${count > 1 ? "minutes" : "minute"}`;
  if (hours === "0") return minuteLabel;
  const hourLabel = `${hours} ${hours === "1" ? "heure" : "heures"}`;
  return count === 0 ? hourLabel : `${hourLabel} ${minuteLabel}`;
}

function sleepTotal(ms: number) {
  const time = parts(ms);
  if (!time)
    return { text: underMinute, spoken: "Moins d’une minute de sommeil enregistré", parts: null };
  return {
    text: `${time.hours} h ${time.minutes}`,
    spoken: `${spokenDuration(time)} de sommeil enregistré`,
    parts: time,
  };
}

export function duration(ms: number): Duration {
  const time = parts(ms);
  if (!time) return { text: underMinute, spoken: "moins d’une minute" };
  const { hours, minutes } = time;
  return {
    text: hours === "0" ? `${Number(minutes)} min` : `${hours} h ${minutes}`,
    spoken: spokenDuration(time),
  };
}

// Find the first change of calendar date on the elapsed axis. A local day can
// have 23 or 25 hours, and an endpoint at midnight needs no extra marker.
function midnightPosition({ startMs, endMs }: Interval, date: Intl.DateTimeFormat) {
  const firstDay = date.format(startMs);
  let before = startMs;
  let after = endMs - 1;
  if (date.format(after) === firstDay) return null;
  while (after - before > 1) {
    const middle = before + Math.floor((after - before) / 2);
    if (date.format(middle) === firstDay) before = middle;
    else after = middle;
  }
  return (after - startMs) / (endMs - startMs);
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
    midnightPosition: midnightPosition({ startMs, endMs }, full),
    title: sameDay ? `Nuit du ${last}` : `Nuit du ${first} au ${last}`,
    date: `${sameDay ? "" : first + " – "}${full.format(endMs)} · Paris`,
  };
}

// Paris uses whole-hour offsets. Compare the displayed endpoints, including
// the end when the clock changes exactly between two periods.
function parisOffset(ms: number, clockTime: string) {
  return (Number(clockTime.slice(0, 2)) - new Date(ms).getUTCHours() + 24) % 24;
}

function prepare(window: NightWindow, night: Recorded): Night {
  const { startMs, endMs, timeZone } = window;
  const clock = new Intl.DateTimeFormat("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit" });
  const { core, deep, rem, awake } = night.stageMs;
  const periods = night.periods.map(({ stage, startMs, endMs }): Period => {
    const start = clock.format(startMs);
    const end = clock.format(endMs);
    const period: Period = {
      startMs,
      phase: stage === "core" ? "light" : stage,
      range: `${start} – ${end}`,
      duration: duration(endMs - startMs),
      // Yoga leaves space unused when flex weights sum to less than one.
      weight: endMs - startMs,
    };
    const before = parisOffset(startMs, start);
    const after = parisOffset(endMs, end);
    if (after > before) period.clockChange = "Passage à l’heure d’été, de 2 h à 3 h.";
    if (after < before) period.clockChange = "Passage à l’heure d’hiver, de 3 h à 2 h.";
    return period;
  });
  const [first, ...rest] = periods;
  if (!first) throw new Error("Missing observation");
  const span = endMs - startMs;
  const calendar = dates(window);
  const start = clock.format(startMs);
  const end = clock.format(endMs);
  // Two whole-hour marks near the thirds. Reserve space for both end labels.
  const ticks = [1, 2]
    .map((n) => Math.ceil((startMs + (n * span) / 3) / hour) * hour)
    .map((instant) => ({ label: clock.format(instant), position: (instant - startMs) / span }))
    .filter(
      ({ label, position }, index, marks) =>
        position <= 0.8 &&
        span >= 3 * hour &&
        position !== calendar.midnightPosition &&
        label !== start &&
        label !== end &&
        label !== marks[index - 1]?.label,
    );

  const phaseTotals = <T>(format: (ms: number) => T) => ({
    light: format(core),
    deep: format(deep),
    rem: format(rem),
    awake: format(awake),
  });
  const common = {
    ...calendar,
    start,
    end,
    periods: [first, ...rest] as const,
    ticks,
  };

  if (night.status === "incomplete")
    return {
      ...common,
      status: night.status,
      phases: phaseTotals((ms) => (ms === 0 ? null : duration(ms))),
      missing: night.missingMs ? duration(night.missingMs) : null,
      unknown: night.unknownMs ? duration(night.unknownMs) : null,
    };
  return {
    ...common,
    status: night.status,
    phases: phaseTotals(duration),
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
