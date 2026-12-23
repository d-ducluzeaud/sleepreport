import type { summarizeTrends } from "./trends";

type Trend = ReturnType<typeof summarizeTrends>;
type HistoryPeriod = {
  days: readonly { date: string; status: Trend["days"][number]["status"]; minutes?: number }[];
  count: number;
  mean?: number;
  min?: number;
  max?: number;
};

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
