import { expect, test } from "@jest/globals";
import { makeConsultation, type Metric } from "./model/consultation";
import { reportCsv } from "./report-csv";

test("rebuilding the same preview after withdrawal drops all reading dates, headers and values", () => {
  const data = {
    period: "30 jours",
    complete: 12,
    total: 30,
    sleep: "7 h 29",
    awake: "20 min",
    sleepMinutes: 449,
    awakeMinutes: 20,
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
        label: "1–13 décembre",
        start: "2026-12-01",
        end: "2026-12-13",
        complete: 12,
        total: 13,
        sleep: "7 h 29",
        awake: "20 min",
        sleepMinutes: 449,
        awakeMinutes: 20,
      },
    ],
  } as const;
  const selection = new Set<Metric>(["heartBpm", "wristDeltaC"]);
  const preview = makeConsultation(data, selection);
  const csv = reportCsv(preview);
  expect(csv).toContain('"58";"-0,2"');
  selection.clear();
  const sleepOnly = reportCsv(makeConsultation(data, selection));
  expect(sleepOnly).not.toMatch(/Constantes|cardiaque|poignet|58|-0,2|2026-12-07/);
  expect(sleepOnly).toContain('"2026-11-14";"2026-11-30";"0";"17";"";""');
  expect(sleepOnly).toContain('"2026-12-01";"2026-12-13";"12";"13";"449";"20"');
});
