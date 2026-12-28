// Fixed wake dates for the shared Minuit 2026 demonstration.
export const periods = [
  { label: "7 jours", start: "2026-12-07", end: "2026-12-13", dates: "Du 7 au 13 décembre 2026" },
  {
    label: "30 jours",
    start: "2026-11-14",
    end: "2026-12-13",
    dates: "Du 14 novembre au 13 décembre 2026",
  },
  {
    label: "6 mois",
    start: "2026-07-01",
    end: "2026-12-31",
    dates: "Du 1er juillet au 31 décembre 2026",
  },
  {
    label: "12 mois",
    start: "2026-01-01",
    end: "2026-12-31",
    dates: "Du 1er janvier au 31 décembre 2026",
  },
] as const;
export type Period = (typeof periods)[number]["label"];

export function consultationPeriod(label: Period) {
  const period = periods.find((item) => item.label === label);
  if (!period) throw new RangeError("Invalid consultation period");
  return period;
}

type Averages = {
  readonly complete: number;
  readonly total: number;
  readonly sleep: string;
  readonly awake: string;
  readonly sleepMinutes: number | null;
  readonly awakeMinutes: number | null;
};

export type ConsultationSleep = Averages & {
  readonly period: Period;
  readonly nights: readonly {
    readonly date: string;
    readonly sleep: string;
    readonly awake: string;
    readonly sleepMinutes: number | "<1";
    readonly awakeMinutes: number | "<1";
    readonly onset: string;
    readonly wake: string;
  }[];
  readonly months: readonly (Averages & {
    readonly label: string;
    readonly start: string;
    readonly end: string;
  })[];
};
