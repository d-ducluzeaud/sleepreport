import { consultationPeriod } from "../../domain/consultation/index.ts";
import { days, disclaimer, type Consultation, type Metric } from "./model/consultation.ts";
import { readingNote, readingPeriod } from "./report-text.ts";

type Cell = string | number | null;

// Only typed numbers may start with a sign. Delimiters inside text stay within one cell.
function quote(cell: Cell) {
  if (typeof cell === "number") return '"' + String(cell).replace(".", ",") + '"';
  const text = (cell ?? "")
    .replaceAll(/[\s\p{Cc}\p{Cf}]+/gu, " ")
    .trim()
    .replaceAll('"', '""');
  return '"' + (/^[=+@＝＋－＠-]/u.test(text) ? "'" : "") + text + '"';
}

const units: Record<Metric, string> = {
  heartBpm: "bpm",
  breathsPerMinute: "resp./min",
  spo2Percent: "%",
  wristDeltaC: "écart en °C, référence simulée fixe",
  sdnnMs: "SDNN en ms",
};

export function reportCsv(report: Consultation) {
  const { start, end } = consultationPeriod(report.period);
  const { series } = report;
  const rows: Cell[][] = [
    [
      "Type",
      "Réveils du (inclus)",
      "Au (inclus)",
      "Nuits complètes",
      "Nuits prévues",
      "Sommeil (min)",
      "Éveil cumulé (min)",
      "Endormissement",
      "Réveil",
      ...series.map(({ title, id }) => title + " (" + units[id] + ")"),
      "Fuseau",
      "Limites",
    ],
  ];
  const sleepTail = [...Array<null>(series.length).fill(null), "Europe/Paris", disclaimer];
  rows.push([
    "Moyenne de la période",
    start,
    end,
    report.complete,
    report.total,
    report.sleepMinutes,
    report.awakeMinutes,
    null,
    null,
    ...sleepTail,
  ]);
  for (const month of report.months) {
    rows.push([
      "Moyenne mensuelle",
      month.start,
      month.end,
      month.complete,
      month.total,
      month.sleepMinutes,
      month.awakeMinutes,
      null,
      null,
      ...sleepTail,
    ]);
  }
  for (const night of report.nights) {
    rows.push([
      "Nuit",
      night.date,
      night.date,
      1,
      1,
      night.sleepMinutes,
      night.awakeMinutes,
      night.onset,
      night.wake,
      ...sleepTail,
    ]);
  }
  if (series.length > 0) {
    const coverage = series
      .map(({ title, count }) => title + " (" + count + "/" + days.length + ")")
      .join(", ");
    const limits = [disclaimer, readingPeriod + ".", coverage + ".", readingNote].join(" ");
    days.forEach((day, index) => {
      const date = "2026-12-" + String(day).padStart(2, "0");
      const readings = series.map(({ points }) => {
        const point = points[index];
        if (point === undefined) throw new Error("Missing consultation reading");
        return point === "invalid" ? "N/D" : point;
      });
      rows.push([
        "Constantes",
        date,
        date,
        null,
        null,
        null,
        null,
        null,
        null,
        ...readings,
        "Europe/Paris",
        limits,
      ]);
    });
  }
  return "\uFEFF" + rows.map((row) => row.map(quote).join(";")).join("\r\n") + "\r\n";
}
