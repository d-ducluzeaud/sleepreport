import { expect, test } from "@jest/globals";
import { makeConsultation } from "./model/consultation";
import { reportPdf } from "./report-pdf";

test("the PDF preserves clipped monthly rows, missing averages and zero for sleep alone", () => {
  const measured = {
    complete: 1,
    sleep: "7 h 28",
    sleepMinutes: 448,
    awake: "0 min",
    awakeMinutes: 0,
  };
  const report = makeConsultation(
    {
      ...measured,
      period: "30 jours",
      total: 30,
      nights: [],
      months: [
        {
          label: "14–30 novembre",
          start: "2026-11-14",
          end: "2026-11-30",
          complete: 0,
          total: 17,
          sleep: "Non disponible",
          awake: "Non disponible",
          sleepMinutes: null,
          awakeMinutes: null,
        },
        {
          ...measured,
          label: "1–13 décembre",
          start: "2026-12-01",
          end: "2026-12-13",
          total: 13,
        },
      ],
    },
    new Set(),
  );
  const pdf = reportPdf(report);
  expect(pdf.readings).toBeNull();
  expect(pdf.nights).toEqual([]);
  expect(pdf.months).toEqual([
    { label: "14–30 novembre", coverage: "0/17", sleep: "Non disponible", awake: "Non disponible" },
    { label: "1–13 décembre", coverage: "1/13", sleep: "7 h 28", awake: "0 min" },
  ]);
});
