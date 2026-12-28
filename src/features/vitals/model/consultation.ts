import { consultationPeriod, type ConsultationSleep } from "../../../domain/consultation/index.ts";

export const metrics = {
  heartBpm: {
    title: "Fréquence cardiaque",
    unit: "Battements par minute",
    short: "bpm",
    color: "#ffb2a1",
  },
  breathsPerMinute: {
    title: "Fréquence respiratoire",
    unit: "Respirations par minute",
    short: "resp./min",
    color: "#94dffe",
  },
  spo2Percent: {
    title: "Saturation en oxygène",
    unit: "SpO₂ en pourcentage",
    short: "%",
    color: "#7ce6ce",
  },
  sdnnMs: {
    title: "Variabilité de la fréquence cardiaque",
    unit: "SDNN en millisecondes",
    short: "ms",
    color: "#b9afff",
  },
  wristDeltaC: {
    title: "Température au poignet",
    unit: "Écart en °C par rapport à une référence simulée identique pour les sept nuits.",
    short: "°C",
    color: "#ffd294",
  },
} as const;

// Dates of waking in the simulated week of December 2026.
export const days = [7, 8, 9, 10, 11, 12, 13] as const;

export type Metric = keyof typeof metrics;
export type Readings = Readonly<Record<(typeof days)[number], number | null>>;
export const weeklyReadings: Readonly<Record<Metric, Readings>> = {
  heartBpm: { 7: 58, 8: 55, 9: null, 10: 61, 11: 63, 12: 56, 13: 59 },
  breathsPerMinute: { 7: 16, 8: 15, 9: 14.5, 10: 17, 11: null, 12: 13, 13: 15 },
  spo2Percent: { 7: 98, 8: null, 9: 97, 10: 98, 11: 96, 12: 97, 13: 98 },
  wristDeltaC: { 7: -0.2, 8: 0, 9: 0.1, 10: null, 11: 0.3, 12: -0.1, 13: 0.2 },
  sdnnMs: { 7: 48, 8: 52, 9: 46, 10: 44, 11: 51, 12: null, 13: 49 },
};
export const period = consultationPeriod("7 jours").dates;
export const disclaimer = "Données simulées. Ce relevé ne permet pas de poser un diagnostic.";

export function present(value: number | null, metric: Metric) {
  if (value === null) return { text: "—", invalid: false, spoken: "aucune mesure", value: null };
  if (
    !Number.isFinite(value) ||
    (metric !== "wristDeltaC" && value < 0) ||
    (metric === "spo2Percent" && value > 100)
  ) {
    return { text: "N/D", invalid: true, spoken: "mesure invalide", value: null };
  }
  const text = String(Math.abs(value)).replace(".", ",");
  if (metric === "wristDeltaC") {
    const sign = value > 0 ? "+" : value < 0 ? "−" : "";
    const direction = value > 0 ? "plus " : value < 0 ? "moins " : "";
    const degrees = Math.abs(value) < 2 ? "degré" : "degrés";
    return {
      text: sign + text,
      invalid: false,
      spoken: `${direction}${text} ${degrees} Celsius par rapport à la référence simulée`,
      value,
    };
  }
  if (metric === "sdnnMs") {
    return { text, invalid: false, spoken: `SDNN, ${text} millisecondes`, value };
  }
  const unit = metric === "spo2Percent" ? "pour cent" : metrics[metric].unit;
  return { text, invalid: false, spoken: `${text} ${unit.toLowerCase()}`, value };
}

type Choice = {
  readonly id: Metric;
  readonly title: string;
  readonly unit: string;
  readonly short: string;
  readonly color: string;
};
type Series = Choice & {
  readonly points: readonly (number | null | "invalid")[];
  readonly values: readonly string[];
  readonly spoken: readonly string[];
  readonly count: number;
};
export type Consultation = ConsultationSleep & {
  readonly series: readonly Series[];
};
const order: readonly Metric[] = [
  "heartBpm",
  "breathsPerMinute",
  "spo2Percent",
  "wristDeltaC",
  "sdnnMs",
];
export const choices: readonly Choice[] = order.map((id) => ({ id, ...metrics[id] }));

function wholeMinutes(value: number) {
  return Number.isSafeInteger(value) && value >= 0;
}

function copyAverages(data: ConsultationSleep | ConsultationSleep["months"][number]) {
  const { complete, total, sleep, awake, sleepMinutes, awakeMinutes } = data;
  if (![sleepMinutes, awakeMinutes].every((value) => value === null || wholeMinutes(value))) {
    throw new Error("Invalid consultation row");
  }
  return { complete, total, sleep, awake, sleepMinutes, awakeMinutes };
}

export function makeConsultation(
  data: ConsultationSleep,
  selected: ReadonlySet<Metric>,
): Consultation {
  const { period, nights, months } = data;
  const weekly = period === "7 jours";
  if (nights.length !== (weekly ? days.length : 0))
    throw new Error("Unexpected consultation dates");
  const rows = weekly
    ? days.map((day, index) => {
        const row = nights[index];
        const date = `2026-12-${String(day).padStart(2, "0")}`;
        if (row?.date !== date) {
          throw new Error("Unexpected consultation dates");
        }
        const { sleep, awake, sleepMinutes, awakeMinutes, onset, wake } = row;
        if (
          ![sleep, awake, onset, wake].every((value) => typeof value === "string") ||
          ![sleepMinutes, awakeMinutes].every((value) => value === "<1" || wholeMinutes(value))
        ) {
          throw new Error("Invalid consultation row");
        }
        return { date, sleep, awake, sleepMinutes, awakeMinutes, onset, wake };
      })
    : [];
  const series = choices
    .filter(({ id }) => selected.has(id))
    .map((choice) => {
      const points = days.map((day) => present(weeklyReadings[choice.id][day], choice.id));
      return {
        ...choice,
        points: points.map((point) => (point.invalid ? ("invalid" as const) : point.value)),
        values: points.map((point) => point.text),
        spoken: points.map((point) => point.spoken),
        count: points.filter((point) => point.value !== null).length,
      };
    });
  return {
    period,
    ...copyAverages(data),
    months: months.map((month) => {
      const { label, start, end } = month;
      if (typeof start !== "string" || typeof end !== "string") {
        throw new Error("Invalid consultation row");
      }
      return { label, start, end, ...copyAverages(month) };
    }),
    nights: rows,
    series,
  };
}
