import { consultationPeriod } from "../../domain/consultation/index.ts";
import { days, disclaimer, type Consultation } from "./model/consultation.ts";
import { doctorSummary, readingLabel, readingNote, readingPeriod } from "./report-text.ts";

// Keep the native handoff limited to display fields from the reviewed snapshot.
export function reportPdf(report: Consultation) {
  return {
    dates: consultationPeriod(report.period).dates,
    summary: doctorSummary(report),
    disclaimer,
    nights: report.nights.map(({ onset, wake, sleep, awake }) => ({ onset, wake, sleep, awake })),
    months: report.months.map(({ label, complete, total, sleep, awake }) => ({
      label,
      coverage: complete + "/" + total,
      sleep,
      awake,
    })),
    readings:
      report.series.length === 0
        ? null
        : {
            period: readingPeriod,
            note: readingNote,
            days,
            series: report.series.map(({ id, title, unit, short, count, values }) => ({
              title: readingLabel(id, title),
              unit,
              short,
              count,
              values,
            })),
          },
  };
}
