import type { summarizeTrends } from "./trends";

type Trend = ReturnType<typeof summarizeTrends>;
type HistoryPeriod = {
  days: readonly { date: string; status: Trend["days"][number]["status"]; minutes?: number }[];
  count: number;
  mean?: number;
  min?: number;
  max?: number;
};

const minutes = (ms: number) => Math.round(ms / 60_000);

// Only the mean is rounded. Keep individual durations and extrema precise
// for the same display rules as the night report. Use the original elapsed
// durations, including a complete night with zero minutes of sleep.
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
    mean: minutes(trend.mean.asleepMs),
    min: Math.min(...values),
    max: Math.max(...values),
  };
}
