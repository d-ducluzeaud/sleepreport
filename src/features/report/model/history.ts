import type { summarizeTrends } from "./trends";

type Trend = ReturnType<typeof summarizeTrends>;
type HistoryPeriod = {
  days: readonly { date: string; status: Trend["days"][number]["status"]; minutes?: number }[];
  count: number;
} & ({ mean: number; min: number; max: number } | { mean?: never; min?: never; max?: never });

// Keep all positions on the same elapsed-time scale, including zero sleep.
export function historyPeriod(trend: Trend): HistoryPeriod {
  const values: number[] = [];
  const days = trend.days.map((day) => {
    const { date, status } = day;
    if (status !== "complete") return { date, status };
    const value = day.asleepMs / 60_000;
    values.push(value);
    return { date, status, minutes: value };
  });
  const period = { days, count: trend.completeNights };
  if (!trend.mean) return period;
  return {
    ...period,
    mean: trend.mean.asleepMs / 60_000,
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

type HistoryYear = {
  months: readonly (HistoryPeriod & { month: string })[];
  semesters: readonly [HistoryPeriod, HistoryPeriod];
};

const minute = 60_000;

// Each total is an integer number of milliseconds. Subtract on that common
// scale so floating point noise can't turn exactly one minute into less.
function deltaInMinutes(a: number, b: number, aCount = 1, bCount = 1) {
  const scale = minute * aCount * bCount;
  return Math.round((a - b) * scale) / scale;
}

function compareWeekends(period: HistoryPeriod) {
  let weekendMs = 0;
  let weekdayMs = 0;
  let weekendCount = 0;
  let weekdayCount = 0;
  for (const { date, minutes } of period.days) {
    // Only complete nights have minutes. The date is already the Paris end date.
    if (minutes === undefined) continue;
    const day = new Date(date).getUTCDay();
    const ms = Math.round(minutes * minute);
    if (day === 0 || day === 6) {
      weekendMs += ms;
      weekendCount++;
    } else {
      weekdayMs += ms;
      weekdayCount++;
    }
  }
  if (!weekendCount || !weekdayCount) return null;
  const weekendMean = weekendMs / (weekendCount * minute);
  const weekdayMean = weekdayMs / (weekdayCount * minute);
  return {
    weekendCount,
    weekdayCount,
    weekendMean,
    weekdayMean,
    delta: deltaInMinutes(weekendMean, weekdayMean, weekendCount, weekdayCount),
  };
}

export function monthInsights(year: HistoryYear, monthIndex: number) {
  const month = year.months[monthIndex];
  if (month?.mean === undefined) return null;
  const prior = year.months[monthIndex - 1];
  const previous =
    prior?.mean === undefined
      ? null
      : {
          month: prior.month,
          count: prior.count,
          days: prior.days.length,
          mean: prior.mean,
          delta: deltaInMinutes(month.mean, prior.mean, month.count, prior.count),
        };
  const half = monthIndex < 6 ? 0 : 1;
  const weekend = compareWeekends(month);
  const context = weekend && compareWeekends(year.semesters[half]);
  // The trend is chronological, so find picks the first date in a tie.
  const firstNight = (minutes: number) => ({
    date: month.days.find((night) => night.minutes === minutes)!.date,
    minutes,
  });
  const extremes =
    month.min === month.max
      ? null
      : {
          delta: deltaInMinutes(month.max, month.min),
          shortest: firstNight(month.min),
          longest: firstNight(month.max),
        };
  return { month, previous, weekend, context, half, extremes };
}
